import { SupportCard, UsageMode } from "./types";

const DECK_STORAGE_KEY = "uma-tool-deck-v1"; // 旧形式(単一編成)。移行用に参照のみ
const DECKS_STORAGE_KEY = "uma-tool-decks-v1"; // 旧形式(共通3編成)。移行用に参照のみ
const MODE_DECKS_STORAGE_KEY = "uma-tool-mode-decks-v1"; // 旧形式(全コース共通)。移行用に参照のみ
export const RACE_DECKS_STORAGE_KEY = "uma-tool-race-decks-v2"; // コース×脚質別保存
export const CUSTOM_SKILLS_STORAGE_KEY = "uma-tool-custom-skills-v1";
// 画面で使うのは active の1枠だけ。過去の保存データを失わず読めるよう、保存形式は3枠のまま維持する
const DECK_SLOT_COUNT = 3;

export type DeckStore = { active: number; slots: number[][] };
export type ModeDeckStore = Record<UsageMode, DeckStore>;
export type RaceDeckStoreMap = Record<string, ModeDeckStore>;
export type CustomSkillsMap = Record<string, string[]>;

export function makeContextKey(race: string, strategy: string): string {
  return `${race}::${strategy}`;
}

export function idsToCards(ids: unknown, cards: SupportCard[]): SupportCard[] {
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

export function emptyModeDeckStore(): ModeDeckStore {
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

export function loadRaceDeckStoreMap(defaultKey: string): RaceDeckStoreMap {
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

export function loadCustomSkillsMap(): CustomSkillsMap {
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
