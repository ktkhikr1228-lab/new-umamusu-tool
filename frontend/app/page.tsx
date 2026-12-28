"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import { CardSearchPanel } from "../src/components/card-search-panel";
import { DeckSlot } from "../src/components/deck-slot";
import { SkillList } from "../src/components/skill-list";
import { UmaDbPanel } from "../src/components/umadb-panel";
import { getCourseGuaranteedGreenSkills } from "../src/lib/course-green-skills";
import { RaceData, StrategyDetail, SupportCard, UsageMode } from "../src/lib/types";
import {
  cn,
  filterSkillsForUsageMode,
  getCardSkills,
  prepareCardItem,
} from "../src/lib/utils";

import cardsData from "../src/data/cards.json";
import raceDataRaw from "../src/data/race_data.json";
import skillDbIdsRaw from "../src/data/skill_db_ids.json";
import skillMasterRaw from "../src/data/skill_master.json";

const STRATEGY_ORDER = ["逃げ", "先行", "差し", "追込"];
const CONTACT_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfGUiRhR6bkJ3V54ywE-D9R_s5LJKAlppjFP2qt4YWFaYucuA/viewform";
const DECK_STORAGE_KEY = "uma-tool-deck-v1"; // 旧形式(単一編成)。移行用に参照のみ
const DECKS_STORAGE_KEY = "uma-tool-decks-v1"; // 旧形式(共通3編成)。移行用に参照のみ
const MODE_DECKS_STORAGE_KEY = "uma-tool-mode-decks-v1"; // 旧形式(全コース共通)。移行用に参照のみ
const RACE_DECKS_STORAGE_KEY = "uma-tool-race-decks-v2"; // コース×脚質別保存
const CUSTOM_SKILLS_STORAGE_KEY = "uma-tool-custom-skills-v1";
const DECK_SLOT_COUNT = 3;

type DeckStore = { active: number; slots: number[][] };
type ModeDeckStore = Record<UsageMode, DeckStore>;
type RaceDeckStoreMap = Record<string, ModeDeckStore>;
type CustomSkillsMap = Record<string, string[]>;

const INITIAL_CARDS = cardsData as SupportCard[];
const INITIAL_RACE_DATA = raceDataRaw as unknown as RaceData;
const SKILL_DB_IDS = skillDbIdsRaw as Record<string, number>;
const SKILL_MASTER = skillMasterRaw as string[];
const INITIAL_RACE = Object.keys(INITIAL_RACE_DATA)[0] || "";

const emptyStrategyDetail: StrategyDetail = {
  super_recommended: [],
  recommended: [],
};

type MobileTab = "search" | "skills" | "deck";

const USAGE_MODE_OPTIONS: Array<{
  value: UsageMode;
  label: string;
  shortLabel: string;
}> = [
  { value: "factor", label: "因子周回", shortLabel: "周回" },
  { value: "training", label: "本育成", shortLabel: "本番" },
];

function makeContextKey(race: string, strategy: string): string {
  return `${race}::${strategy}`;
}

function idsToCards(ids: unknown, cards: SupportCard[]): SupportCard[] {
  if (!Array.isArray(ids)) return [];
  const cardById = new Map(cards.map((card) => [card.id, card]));
  return ids
    .map((id) => cardById.get(id as number))
    .filter((card): card is SupportCard => Boolean(card))
    .slice(0, 6);
}

function emptyDeckStore(): DeckStore {
  return { active: 0, slots: Array.from({ length: DECK_SLOT_COUNT }, () => []) };
}

function toDeckStore(value: unknown): DeckStore | null {
  if (!value || typeof value !== "object") return null;

  const parsed = value as Partial<DeckStore>;
  const slots = Array.from({ length: DECK_SLOT_COUNT }, (_, index) => {
    const slot = parsed.slots?.[index];
    return Array.isArray(slot) ? (slot as number[]) : [];
  });
  const active =
    typeof parsed.active === "number" &&
    parsed.active >= 0 &&
    parsed.active < DECK_SLOT_COUNT
      ? parsed.active
      : 0;
  return { active, slots };
}

function emptyModeDeckStore(): ModeDeckStore {
  return {
    factor: emptyDeckStore(),
    training: emptyDeckStore(),
  };
}

function loadLegacyModeDeckStore(): ModeDeckStore | null {
  try {
    const modeRaw = window.localStorage.getItem(MODE_DECKS_STORAGE_KEY);
    if (modeRaw) {
      const parsed = JSON.parse(modeRaw) as Partial<ModeDeckStore>;
      const factor = toDeckStore(parsed.factor);
      const training = toDeckStore(parsed.training);
      if (factor && training) return { factor, training };
    }

    const previousRaw = window.localStorage.getItem(DECKS_STORAGE_KEY);
    if (previousRaw) {
      const factor = toDeckStore(JSON.parse(previousRaw));
      if (factor) return { factor, training: emptyDeckStore() };
    }

    const legacy = window.localStorage.getItem(DECK_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed)) {
        const slots = Array.from({ length: DECK_SLOT_COUNT }, (_, index) =>
          index === 0 ? (parsed as number[]) : []
        );
        return { factor: { active: 0, slots }, training: emptyDeckStore() };
      }
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

function loadRaceDeckStoreMap(defaultKey: string): RaceDeckStoreMap {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(RACE_DECKS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, Partial<ModeDeckStore>>;
      if (parsed && typeof parsed === "object") {
        const sanitized: RaceDeckStoreMap = {};
        for (const [k, v] of Object.entries(parsed)) {
          const factor = toDeckStore(v?.factor);
          const training = toDeckStore(v?.training);
          if (factor && training) {
            sanitized[k] = { factor, training };
          }
        }
        return sanitized;
      }
    }

    const migrated = loadLegacyModeDeckStore();
    if (migrated && defaultKey) {
      return { [defaultKey]: migrated };
    }
  } catch {
    // ignore malformed storage
  }
  return {};
}

function loadCustomSkillsMap(): CustomSkillsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CUSTOM_SKILLS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: CustomSkillsMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        out[k] = v.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export default function Home() {
  const [searchKeyword, setSearchKeyword] = useState("");
  const [activeFilter, setActiveFilter] = useState("すべて");
  const [activeRarity, setActiveRarity] = useState("すべて");
  const cards = INITIAL_CARDS;
  const raceData = INITIAL_RACE_DATA;
  const [raceDecksMap, setRaceDecksMap] = useState<RaceDeckStoreMap>({});
  const [customSkillsMap, setCustomSkillsMap] = useState<CustomSkillsMap>({});
  const [selectedRace, setSelectedRace] = useState(INITIAL_RACE);
  const [strategy, setStrategy] = useState("先行");
  const [usageMode, setUsageMode] = useState<UsageMode>("factor");
  const [mobileTab, setMobileTab] = useState<MobileTab>("search");
  const [deckRestored, setDeckRestored] = useState(false);
  const [draggedSlotIndex, setDraggedSlotIndex] = useState<number | null>(null);
  const [draggedSearchCard, setDraggedSearchCard] = useState<SupportCard | null>(null);
  const [dragOverSlotIndex, setDragOverSlotIndex] = useState<number | null>(null);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customSkillDraft, setCustomSkillDraft] = useState("");
  // 単一マウント制御: SSR時はデスクトップ側のみ描画し、HTML二重出力(4.39MB肥大化)を防ぐ
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const sync = () => setIsDesktop(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const raceOptions = useMemo(() => Object.keys(raceData), [raceData]);

  const strategyOptions = useMemo(() => {
    if (!selectedRace || !raceData[selectedRace]) return [];
    return Object.keys(raceData[selectedRace]).sort((a, b) => {
      const indexA = STRATEGY_ORDER.indexOf(a);
      const indexB = STRATEGY_ORDER.indexOf(b);
      return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB);
    });
  }, [raceData, selectedRace]);

  const availableStrategies = useMemo(
    () => new Set(strategyOptions),
    [strategyOptions]
  );

  const effectiveStrategy = availableStrategies.has(strategy)
    ? strategy
    : strategyOptions[0] || "";

  const contextKey = useMemo(
    () => makeContextKey(selectedRace, effectiveStrategy),
    [selectedRace, effectiveStrategy]
  );

  // 初回マウント時に localStorage からコース×脚質別編成とカスタムスキルを復元
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setRaceDecksMap(loadRaceDeckStoreMap(makeContextKey(INITIAL_RACE, "先行")));
      setCustomSkillsMap(loadCustomSkillsMap());
      setDeckRestored(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 編成が変わるたびに自動保存
  useEffect(() => {
    if (!deckRestored) return;
    window.localStorage.setItem(RACE_DECKS_STORAGE_KEY, JSON.stringify(raceDecksMap));
  }, [deckRestored, raceDecksMap]);

  // カスタムスキルが変わるたびに自動保存
  useEffect(() => {
    if (!deckRestored) return;
    window.localStorage.setItem(
      CUSTOM_SKILLS_STORAGE_KEY,
      JSON.stringify(customSkillsMap)
    );
  }, [deckRestored, customSkillsMap]);

  const modeDecks: ModeDeckStore = useMemo(
    () => raceDecksMap[contextKey] || emptyModeDeckStore(),
    [contextKey, raceDecksMap]
  );

  const activeSlot = modeDecks[usageMode].active;

  const deck = useMemo(
    () => idsToCards(modeDecks[usageMode].slots[activeSlot], cards),
    [activeSlot, cards, modeDecks, usageMode]
  );

  const trainingDeck = useMemo(() => {
    const trainingStore = modeDecks.training;
    return idsToCards(trainingStore.slots[trainingStore.active], cards);
  }, [cards, modeDecks.training]);

  const updateCurrentDeck = (
    update: (currentDeck: SupportCard[]) => SupportCard[]
  ) => {
    setRaceDecksMap((prevMap) => {
      const current = prevMap[contextKey] || emptyModeDeckStore();
      const store = current[usageMode];
      const currentDeck = idsToCards(store.slots[store.active], cards);
      const nextDeck = update(currentDeck).slice(0, 6);
      const nextStore: DeckStore = {
        active: store.active,
        slots: store.slots.map((slot, index) =>
          index === store.active ? nextDeck.map((card) => card.id) : slot
        ),
      };
      return {
        ...prevMap,
        [contextKey]: { ...current, [usageMode]: nextStore },
      };
    });
  };


  const handleSkillSearch = (skill: string) => {
    setSearchKeyword(skill);
    setActiveFilter("すべて");
    setMobileTab("search");
  };

  const currentCustomSkills = useMemo(
    () => customSkillsMap[contextKey] || [],
    [contextKey, customSkillsMap]
  );

  const addCustomSkill = () => {
    const value = customSkillDraft.trim();
    if (!value) return;
    setCustomSkillsMap((prev) => {
      const list = prev[contextKey] || [];
      if (list.includes(value)) return prev;
      return { ...prev, [contextKey]: [...list, value] };
    });
    setCustomSkillDraft("");
  };

  const removeCustomSkill = (skill: string) => {
    setCustomSkillsMap((prev) => {
      const list = prev[contextKey] || [];
      return { ...prev, [contextKey]: list.filter((s) => s !== skill) };
    });
  };

  const courseGreenSkills = useMemo(
    () => getCourseGuaranteedGreenSkills(selectedRace),
    [selectedRace]
  );

  const currentStrategyDetail = useMemo(() => {
    if (!selectedRace || !raceData[selectedRace] || !effectiveStrategy) {
      return emptyStrategyDetail;
    }

    const detail = raceData[selectedRace][effectiveStrategy];
    if (!detail || Array.isArray(detail)) return emptyStrategyDetail;
    return {
      super_recommended: [...detail.super_recommended, ...currentCustomSkills],
      recommended: [...detail.recommended, ...courseGreenSkills],
    };
  }, [courseGreenSkills, currentCustomSkills, effectiveStrategy, raceData, selectedRace]);

  const trainingStrategyDetail = useMemo(() => {
    const superRecommended = filterSkillsForUsageMode(
      currentStrategyDetail.super_recommended,
      "training"
    );
    const superRecommendedSet = new Set(superRecommended);
    const recommended = filterSkillsForUsageMode(
      currentStrategyDetail.recommended,
      "training"
    ).filter((skill) => !superRecommendedSet.has(skill));

    return {
      super_recommended: superRecommended,
      recommended,
    };
  }, [currentStrategyDetail]);

  const factorStrategyDetail = useMemo(() => {
    const superRecommended = filterSkillsForUsageMode(
      currentStrategyDetail.super_recommended,
      "factor"
    );
    const superRecommendedSet = new Set(superRecommended);
    const recommended = filterSkillsForUsageMode(
      currentStrategyDetail.recommended,
      "factor"
    ).filter((skill) => !superRecommendedSet.has(skill));

    return {
      super_recommended: superRecommended,
      recommended,
    };
  }, [currentStrategyDetail]);

  const trainingDeckFactorSkills = useMemo(() => {
    const skills = new Set<string>();
    trainingDeck.forEach((card) => {
      getCardSkills(card, "factor").forEach((skill) => skills.add(skill));
    });
    return skills;
  }, [trainingDeck]);

  const parentFactorDetail = useMemo(() => {
    const superRecommended = factorStrategyDetail.super_recommended.filter(
      (skill) => !trainingDeckFactorSkills.has(skill)
    );
    const superRecommendedSet = new Set(superRecommended);
    const recommended = factorStrategyDetail.recommended.filter(
      (skill) =>
        !trainingDeckFactorSkills.has(skill) && !superRecommendedSet.has(skill)
    );

    return {
      super_recommended: superRecommended,
      recommended,
    };
  }, [factorStrategyDetail, trainingDeckFactorSkills]);

  const visibleStrategyDetail =
    usageMode === "training" ? trainingStrategyDetail : parentFactorDetail;

  const allTargetSkills = useMemo(
    () => [
      ...visibleStrategyDetail.super_recommended,
      ...visibleStrategyDetail.recommended,
    ],
    [visibleStrategyDetail]
  );

  const deckSkills = useMemo(() => {
    const skills = new Set<string>();
    deck.forEach((card) => {
      getCardSkills(card, usageMode).forEach((skill) => skills.add(skill));
    });
    return skills;
  }, [deck, usageMode]);

  const missingSuperSkills = useMemo(
    () =>
      visibleStrategyDetail.super_recommended.filter(
        (skill) => !deckSkills.has(skill)
      ),
    [visibleStrategyDetail, deckSkills]
  );

  const missingRecommendedSkills = useMemo(
    () =>
      visibleStrategyDetail.recommended.filter(
        (skill) => !deckSkills.has(skill)
      ),
    [visibleStrategyDetail, deckSkills]
  );

  const coveredFactorSkills = useMemo(
    () =>
      allTargetSkills.filter((skill) => deckSkills.has(skill)),
    [allTargetSkills, deckSkills]
  );

  const missingSuperSet = useMemo(
    () => new Set(missingSuperSkills),
    [missingSuperSkills]
  );

  const missingRecommendedSet = useMemo(
    () => new Set(missingRecommendedSkills),
    [missingRecommendedSkills]
  );

  // Setベースの事前スコア計算＋ヒットスキル先頭ソート
  const displayedCards = useMemo(() => {
    let filtered = cards;

    if (activeFilter !== "すべて") {
      filtered =
        activeFilter === "友人/グループ"
          ? filtered.filter(
              (card) =>
                card.type.includes("友人") || card.type.includes("グループ")
            )
          : filtered.filter((card) => card.type.includes(activeFilter));
    }

    if (activeRarity !== "すべて") {
      filtered = filtered.filter((card) => card.rarity === activeRarity);
    }

    const keyword = searchKeyword.trim().toLowerCase();
    const prepared = filtered
      .map((card) =>
        prepareCardItem(card, missingSuperSet, missingRecommendedSet, usageMode)
      )
      .filter((item) => {
        if (!keyword) return true;
        return (
          item.card.name.toLowerCase().includes(keyword) ||
          item.card.char.toLowerCase().includes(keyword) ||
          item.card.card.toLowerCase().includes(keyword) ||
          item.skills.some((skill) => skill.toLowerCase().includes(keyword))
        );
      });

    prepared.sort((a, b) => b.score - a.score);
    return prepared;
  }, [
    activeFilter,
    activeRarity,
    cards,
    missingRecommendedSet,
    missingSuperSet,
    searchKeyword,
    usageMode,
  ]);

  // 同一キャラのサポカ重複編成をガード
  const addToDeck = (card: SupportCard) => {
    if (
      deck.length >= 6 ||
      deck.some(
        (deckCard) =>
          deckCard.id === card.id ||
          (Boolean(card.char) && deckCard.char === card.char)
      )
    ) {
      return;
    }
    updateCurrentDeck((currentDeck) => [...currentDeck, card]);
  };

  const removeFromDeck = (card?: SupportCard) => {
    if (!card) return;
    updateCurrentDeck((currentDeck) =>
      currentDeck.filter((deckCard) => deckCard.id !== card.id)
    );
  };

  const moveDeckCard = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    updateCurrentDeck((currentDeck) => {
      if (fromIndex < 0 || fromIndex >= currentDeck.length) return currentDeck;
      const next = [...currentDeck];
      const [moved] = next.splice(fromIndex, 1);
      const clampedTo = Math.max(0, Math.min(toIndex, next.length));
      next.splice(clampedTo, 0, moved);
      return next;
    });
  };

  const dropCardToSlot = (card: SupportCard, targetSlotIndex: number) => {
    updateCurrentDeck((currentDeck) => {
      if (currentDeck.some((deckCard) => deckCard.id === card.id)) {
        return currentDeck;
      }
      const hasSameCharElsewhere = currentDeck.some(
        (deckCard, idx) =>
          idx !== targetSlotIndex && Boolean(card.char) && deckCard.char === card.char
      );
      if (hasSameCharElsewhere) return currentDeck;
      if (targetSlotIndex < currentDeck.length) {
        const next = [...currentDeck];
        next[targetSlotIndex] = card;
        return next;
      }
      if (currentDeck.length >= 6) return currentDeck;
      return [...currentDeck, card];
    });
  };

  const cardSearchPanelProps = {
    searchKeyword,
    onSearchChange: setSearchKeyword,
    activeFilter,
    onFilterChange: setActiveFilter,
    activeRarity,
    onRarityChange: setActiveRarity,
    usageMode,
    displayedCards,
    deck,
    missingSuperSet,
    missingRecommendedSet,
    onAddCard: addToDeck,
    onSkillClick: handleSkillSearch,
    draggingCardId: draggedSearchCard?.id ?? null,
    onCardDragStart: (card: SupportCard) => {
      setDraggedSlotIndex(null);
      setDraggedSearchCard(card);
    },
    onCardDragEnd: () => {
      setDraggedSearchCard(null);
      setDragOverSlotIndex(null);
    },
  };

  const renderDeckActionButtons = (compact = false) => (
    <button
      type="button"
      onClick={() => updateCurrentDeck(() => [])}
      className={cn(
        "material-button-secondary flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-semibold transition",
        compact ? "min-w-[92px] px-3 py-1.5" : "min-w-[64px] px-2.5 py-1.5"
      )}
    >
      {compact ? "編成クリア" : "クリア"}
    </button>
  );

  const renderRaceHeader = (compact = false) => {
    if (compact) {
      return (
        <header className="flex-shrink-0 border-b border-border bg-card px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <h1 className="whitespace-nowrap text-sm font-semibold text-card-foreground">
              目標条件
            </h1>
            <a
              href={CONTACT_FORM_URL}
              target="_blank"
              rel="noreferrer"
              className="material-button-secondary flex min-w-[56px] items-center justify-center whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
            >
              要望
            </a>
          </div>

          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <div className="relative min-w-0">
              <select
                value={selectedRace}
                onChange={(event) => setSelectedRace(event.target.value)}
                className="h-9 w-full min-w-0 appearance-none truncate whitespace-nowrap rounded-md border border-input bg-card px-3 pr-8 text-sm font-medium outline-none focus:ring-2 focus:ring-ring"
              >
                {raceOptions.length === 0 ? (
                  <option value="">レースデータなし</option>
                ) : (
                  raceOptions.map((race) => (
                    <option key={race} value={race}>
                      {race}
                    </option>
                  ))
                )}
              </select>
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                v
              </span>
            </div>

            <div className="flex shrink-0 rounded-md border border-border bg-secondary p-0.5">
              {USAGE_MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setUsageMode(option.value)}
                  className={cn(
                    "min-w-[48px] whitespace-nowrap rounded px-2 py-1 text-xs font-semibold transition",
                    usageMode === option.value
                      ? "material-tab-active text-card-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {option.shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2">
            {selectedRace ? (
              <div className="grid w-full grid-cols-4 rounded-md border border-border bg-secondary p-0.5">
                {STRATEGY_ORDER.map((option) => {
                  const isAvailable = availableStrategies.has(option);
                  const isActive = effectiveStrategy === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        if (isAvailable) setStrategy(option);
                      }}
                      disabled={!isAvailable}
                      title={isAvailable ? option : `${option}は準備中です`}
                      className={cn(
                        "min-h-8 rounded px-1.5 py-0.5 text-xs font-medium transition",
                        isActive
                          ? "material-tab-active text-card-foreground"
                          : isAvailable
                            ? "text-muted-foreground hover:text-foreground"
                            : "cursor-not-allowed text-muted-foreground/45"
                      )}
                    >
                      <span className="block leading-tight">{option}</span>
                      {!isAvailable ? (
                        <span className="block whitespace-nowrap text-[9px] font-normal leading-tight">
                          準備中
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="block rounded-md bg-secondary px-3 py-1.5 text-xs font-medium text-muted-foreground">
                脚質なし
              </span>
            )}
          </div>
        </header>
      );
    }

    return (
      <header className="flex-shrink-0 border-b border-border bg-card px-6 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <h1 className="flex items-center gap-2 whitespace-nowrap text-base font-semibold text-card-foreground">
              目標条件
            </h1>

            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="relative min-w-0">
                <select
                  value={selectedRace}
                  onChange={(event) => setSelectedRace(event.target.value)}
                  className="w-full min-w-0 appearance-none truncate whitespace-nowrap rounded-md border border-input bg-card px-3 py-1.5 pr-8 text-sm font-medium outline-none focus:ring-2 focus:ring-ring md:w-[220px] lg:w-[260px]"
                >
                  {raceOptions.length === 0 ? (
                    <option value="">レースデータなし</option>
                  ) : (
                    raceOptions.map((race) => (
                      <option key={race} value={race}>
                        {race}
                      </option>
                    ))
                  )}
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  v
                </span>
              </div>

              {selectedRace ? (
                <div className="grid w-[280px] shrink-0 grid-cols-4 rounded-md border border-border bg-secondary p-0.5">
                  {STRATEGY_ORDER.map((option) => {
                    const isAvailable = availableStrategies.has(option);
                    const isActive = effectiveStrategy === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          if (isAvailable) setStrategy(option);
                        }}
                        disabled={!isAvailable}
                        title={isAvailable ? option : `${option}は準備中です`}
                        className={cn(
                          "min-h-9 rounded px-2 py-1 text-xs font-medium transition",
                          isActive
                            ? "material-tab-active text-card-foreground"
                            : isAvailable
                              ? "text-muted-foreground hover:text-foreground"
                              : "cursor-not-allowed text-muted-foreground/45"
                        )}
                      >
                        <span className="block leading-tight">{option}</span>
                        {!isAvailable ? (
                          <span className="block whitespace-nowrap text-[10px] font-normal leading-tight">
                            準備中
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span className="rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  脚質なし
                </span>
              )}
            </div>

            <div className="flex shrink-0 rounded-md border border-border bg-secondary p-0.5">
              {USAGE_MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setUsageMode(option.value)}
                  className={cn(
                    "min-w-[72px] whitespace-nowrap rounded px-3 py-1 text-xs font-semibold transition",
                    usageMode === option.value
                      ? "material-tab-active text-card-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <a
              href={CONTACT_FORM_URL}
              target="_blank"
              rel="noreferrer"
              className="material-button-secondary flex min-w-[96px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition"
            >
              不具合・要望
            </a>
          </div>
        </div>
      </header>
    );
  };

  const renderSkillPanel = () => (
    <section className="flex-shrink-0 overflow-hidden rounded-lg border border-border bg-card px-4 py-2">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {usageMode === "training"
            ? "本育成6枚にないスキルを親因子候補に引き継ぎ（確定緑自動補完）"
            : "本育成サポカにない親因子候補スキルを表示中"}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCustomInput((v) => !v)}
            className="material-button-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold"
          >
            {showCustomInput ? "追加欄を閉じる" : "＋スキル追加"}
          </button>
          {usageMode === "training" ? (
            <button
              type="button"
              onClick={() => {
                setUsageMode("factor");
                setMobileTab("skills");
              }}
              className="material-button-primary rounded-md px-3 py-1.5 text-xs font-semibold"
            >
              因子周回へ引き継ぐ
            </button>
          ) : null}
        </div>
      </div>

      {showCustomInput ? (
        <div className="mb-3 rounded-md border border-border bg-secondary/40 p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              list="uma-skill-master-list"
              value={customSkillDraft}
              onChange={(e) => setCustomSkillDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomSkill();
                }
              }}
              placeholder="ガイド外の欲しいスキルを追加（例: 地固め）"
              className="min-w-[200px] flex-1 rounded-md border border-input bg-card px-2.5 py-1 text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <datalist id="uma-skill-master-list">
              {SKILL_MASTER.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <button
              type="button"
              onClick={addCustomSkill}
              className="material-button-primary rounded-md px-3 py-1 text-xs font-semibold"
            >
              追加
            </button>
          </div>
          {currentCustomSkills.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {currentCustomSkills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => removeCustomSkill(skill)}
                  title="クリックで削除"
                  className="rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-100"
                >
                  {skill} ×
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <SkillList
        strategyDetail={visibleStrategyDetail}
        deckSkills={deckSkills}
        onSkillClick={handleSkillSearch}
      />

      {usageMode === "factor" ? (
        <UmaDbPanel
          missingSuperSkills={missingSuperSkills}
          missingRecommendedSkills={missingRecommendedSkills}
          coveredSkills={coveredFactorSkills}
          skillDbIds={SKILL_DB_IDS}
        />
      ) : null}
    </section>
  );

  const renderDeckGrid = (
    columns: 2 | 3,
    headerActions?: ReactNode,
    fillHeight = false
  ) => (
    <section
      className={cn(
        "min-h-0 rounded-lg border border-border bg-card p-3",
        fillHeight && "flex h-full flex-col"
      )}
    >
      <div className="mb-2 flex shrink-0 items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-card-foreground">編成</h2>
          <span className="text-xs font-semibold text-card-foreground">
            {deck.length}/6枚
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {headerActions}
        </div>
      </div>
      <div
        className={cn(
          "grid gap-2.5",
          columns === 2 ? "grid-cols-2" : "grid-cols-3",
          fillHeight && "min-h-0 flex-1 grid-rows-2"
        )}
      >
        {Array.from({ length: 6 }).map((_, index) => (
          <DeckSlot
            key={index}
            card={deck[index]}
            slotIndex={index}
            allTargetSkills={allTargetSkills}
            usageMode={usageMode}
            onRemove={() => removeFromDeck(deck[index])}
            fillHeight={fillHeight}
            isDragging={draggedSlotIndex === index}
            isDragOver={
              dragOverSlotIndex === index &&
              ((draggedSlotIndex !== null && draggedSlotIndex !== index) ||
                draggedSearchCard !== null)
            }
            onDragStart={() => {
              setDraggedSearchCard(null);
              setDraggedSlotIndex(index);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              if (dragOverSlotIndex !== index) {
                setDragOverSlotIndex(index);
              }
            }}
            onDrop={() => {
              if (draggedSlotIndex !== null) {
                moveDeckCard(draggedSlotIndex, index);
              } else if (draggedSearchCard !== null) {
                dropCardToSlot(draggedSearchCard, index);
              }
              setDraggedSlotIndex(null);
              setDraggedSearchCard(null);
              setDragOverSlotIndex(null);
            }}
            onDragEnd={() => {
              setDraggedSlotIndex(null);
              setDraggedSearchCard(null);
              setDragOverSlotIndex(null);
            }}
          />
        ))}
      </div>
    </section>
  );

  const renderMobileNavButton = ({
    tab,
    label,
    suffix,
  }: {
    tab: MobileTab;
    label: string;
    suffix?: string;
  }) => (
    <button
      type="button"
      onClick={() => setMobileTab(tab)}
      className={cn(
        "flex flex-1 flex-col items-center justify-center rounded-lg px-2 py-2 text-xs font-semibold transition-colors",
        mobileTab === tab
          ? "material-button-primary is-subtle"
          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
      )}
    >
      <span>{label}</span>
      {suffix ? <span className="text-[10px] opacity-80">{suffix}</span> : null}
    </button>
  );

  if (isDesktop) {
    return (
      <div className="flex h-screen overflow-hidden bg-background font-sans text-foreground">
        <CardSearchPanel {...cardSearchPanelProps} />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {renderRaceHeader()}

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-2.5">
            <div className="mx-auto flex h-full min-h-[540px] max-w-5xl flex-col gap-2.5">
              {renderSkillPanel()}
              <div className="min-h-0 flex-1">
                {renderDeckGrid(3, renderDeckActionButtons(true), true)}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-background font-sans text-foreground">
      {renderRaceHeader(true)}

      <main className="min-h-0 flex-1 overflow-hidden px-3 pb-3 pt-2">
        {mobileTab === "search" ? (
          <CardSearchPanel {...cardSearchPanelProps} variant="embedded" />
        ) : null}

        {mobileTab === "skills" ? (
          <div className="custom-scrollbar h-full overflow-y-auto">
            {renderSkillPanel()}
          </div>
        ) : null}

        {mobileTab === "deck" ? (
          <div className="custom-scrollbar h-full overflow-y-auto">
            {renderDeckGrid(2, renderDeckActionButtons())}
          </div>
        ) : null}
      </main>

      <nav className="grid grid-cols-3 gap-2 border-t-2 border-border bg-card p-2">
        {renderMobileNavButton({ tab: "search", label: "サポカ探し" })}
        {renderMobileNavButton({ tab: "skills", label: "スキル" })}
        {renderMobileNavButton({
          tab: "deck",
          label: "編成",
          suffix: `${deck.length}/6`,
        })}
      </nav>
    </div>
  );
}
