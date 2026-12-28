"use client";

import { type ReactNode, useState } from "react";
import { getTypeStyle, type PreparedCardItem } from "../lib/utils";
import { SupportCard, UsageMode } from "../lib/types";

const FILTERS = [
  "すべて",
  "スピード",
  "スタミナ",
  "パワー",
  "根性",
  "賢さ",
  "友人/グループ",
];

const RARITY_FILTERS = ["すべて", "SSR", "SR", "R"];
const INITIAL_VISIBLE_COUNT = 40;
const VISIBLE_STEP = 40;

type CardSearchPanelProps = {
  searchKeyword: string;
  onSearchChange: (value: string) => void;
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  activeRarity: string;
  onRarityChange: (rarity: string) => void;
  usageMode: UsageMode;
  displayedCards: PreparedCardItem[];
  deck: SupportCard[];
  missingSuperSet: Set<string>;
  missingRecommendedSet: Set<string>;
  onAddCard: (card: SupportCard) => void;
  onSkillClick?: (skill: string) => void;
  draggingCardId?: SupportCard["id"] | null;
  onCardDragStart?: (card: SupportCard) => void;
  onCardDragEnd?: () => void;
  variant?: "sidebar" | "embedded";
  headerActions?: ReactNode;
};

export function CardSearchPanel({
  searchKeyword,
  onSearchChange,
  activeFilter,
  onFilterChange,
  activeRarity,
  onRarityChange,
  usageMode,
  displayedCards,
  deck,
  missingSuperSet,
  missingRecommendedSet,
  onAddCard,
  onSkillClick,
  draggingCardId = null,
  onCardDragStart,
  onCardDragEnd,
  variant = "sidebar",
  headerActions,
}: CardSearchPanelProps) {
  const isEmbedded = variant === "embedded";
  const filterKey = `${searchKeyword}|${activeFilter}|${activeRarity}|${usageMode}`;
  const [pagination, setPagination] = useState({
    key: filterKey,
    count: INITIAL_VISIBLE_COUNT,
  });
  const visibleCount =
    pagination.key === filterKey ? pagination.count : INITIAL_VISIBLE_COUNT;

  const deckIdSet = new Set(deck.map((c) => c.id));
  const deckCharSet = new Set(deck.map((c) => c.char).filter(Boolean));
  const visibleItems = displayedCards.slice(0, visibleCount);
  const remainingCount = Math.max(0, displayedCards.length - visibleItems.length);
  const hasActiveFilters =
    Boolean(searchKeyword.trim()) || activeFilter !== "すべて" || activeRarity !== "すべて";

  return (
    <aside
      className={`flex h-full flex-col bg-card ${
        isEmbedded
          ? "w-full rounded-lg border border-border"
          : "w-[400px] flex-shrink-0 border-r border-border"
      }`}
    >
      <div className={`border-b border-border bg-card ${isEmbedded ? "p-3" : "px-4 py-3"}`}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80">
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13.5 13.5 17 17" strokeLinecap="round" />
              </svg>
            </span>
            <h1 className="whitespace-nowrap text-sm font-bold tracking-tight text-card-foreground">
              サポカ検索
            </h1>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  onSearchChange("");
                  onFilterChange("すべて");
                  onRarityChange("すべて");
                }}
                className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              >
                条件クリア
              </button>
            ) : null}
            {headerActions}
          </div>
        </div>

        <div className="relative mb-2.5">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.5 13.5 17 17" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={searchKeyword}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="スキル名・キャラ名・カード名で検索..."
            className="w-full rounded-lg border border-input bg-secondary/35 py-1.5 pl-8 pr-8 text-sm font-medium outline-none transition placeholder:text-muted-foreground/80 focus:bg-card focus:ring-2 focus:ring-ring"
          />
          {searchKeyword ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="検索語をクリア"
              className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-xs font-bold text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              ×
            </button>
          ) : null}
        </div>

        <div className="mb-2 grid grid-cols-4 gap-1">
          {FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => onFilterChange(filter)}
              className={`rounded-md px-1 py-1 text-[11px] font-semibold transition-colors ${
                activeFilter === filter
                  ? "material-button-primary"
                  : "bg-secondary/70 text-secondary-foreground hover:bg-secondary"
              }`}
            >
              {filter === "友人/グループ" ? "友人/グル" : filter}
            </button>
          ))}
        </div>

        <div
          className="grid grid-cols-4 gap-1 rounded-lg border border-border/70 bg-secondary/60 p-0.5"
          aria-label="レアリティ絞り込み"
        >
          {RARITY_FILTERS.map((rarity) => (
            <button
              key={rarity}
              type="button"
              onClick={() => onRarityChange(rarity)}
              className={`rounded-md py-1 text-[11px] font-semibold transition ${
                activeRarity === rarity
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {rarity}
            </button>
          ))}
        </div>
      </div>

      <div className={`flex min-h-0 flex-1 flex-col bg-background/60 ${isEmbedded ? "p-3" : "px-4 py-3"}`}>
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-xs font-semibold text-card-foreground">
            候補 {displayedCards.length}枚
            {remainingCount > 0 ? `（上位${visibleItems.length}枚表示）` : ""}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
              おすすめ順
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              {usageMode === "factor" ? "因子用" : "本育成用"}
            </span>
          </div>
        </div>

        <div className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
          {visibleItems.map((item) => {
            const { card, score, sortedSkills, superHitCount, recommendedHitCount } = item;
            const isAdded = deckIdSet.has(card.id);
            const isSameChar = !isAdded && Boolean(card.char) && deckCharSet.has(card.char);
            const canDrag = !isAdded && !isSameChar;
            const isDragging = draggingCardId === card.id;
            const style = getTypeStyle(card.type);

            return (
              <div
                key={card.id}
                draggable={canDrag}
                onDragStart={canDrag ? () => onCardDragStart?.(card) : undefined}
                onDragEnd={canDrag ? () => onCardDragEnd?.() : undefined}
                className={`rounded-md border bg-card p-3 transition ${
                  score > 0 && !isAdded && !isSameChar
                    ? "border-emerald-400"
                    : "border-border"
                } ${canDrag ? "cursor-grab active:cursor-grabbing" : ""} ${
                  isDragging ? "opacity-45" : ""
                }`}
              >
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text}`}
                      >
                        {card.type}
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${
                          card.rarity === "SSR"
                            ? "text-amber-600"
                            : "text-muted-foreground"
                        }`}
                      >
                        {card.rarity}
                      </span>
                      {superHitCount > 0 ? (
                        <span
                          className="rounded-full border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700"
                          title="不足している超おすすめスキルの所持数"
                        >
                          超{superHitCount}
                        </span>
                      ) : null}
                      {recommendedHitCount > 0 ? (
                        <span
                          className="rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700"
                          title="不足しているおすすめスキルの所持数"
                        >
                          推{recommendedHitCount}
                        </span>
                      ) : null}
                    </div>
                    <div className="line-clamp-2 text-sm font-semibold leading-snug text-card-foreground">
                      {card.name}
                    </div>
                  </div>
                  <div className="flex w-[72px] flex-shrink-0 flex-col items-stretch gap-1">
                    <button
                      type="button"
                      onClick={() => onAddCard(card)}
                      disabled={isAdded || isSameChar || deck.length >= 6}
                      title={
                        isSameChar
                          ? `${card.char}はすでに編成に入っています`
                          : undefined
                      }
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                        isAdded || isSameChar
                          ? "material-button-secondary opacity-70"
                          : "material-button-primary disabled:bg-secondary disabled:text-muted-foreground"
                      }`}
                    >
                      {isAdded ? "編成済" : isSameChar ? "同キャラ" : "追加"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {sortedSkills.slice(0, 12).map((skill) => {
                    const superHit = missingSuperSet.has(skill);
                    const recommendedHit = missingRecommendedSet.has(skill);

                    const chipClass = `rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      superHit
                        ? "border border-rose-300 bg-rose-50 text-rose-700"
                        : recommendedHit
                          ? "border border-amber-300 bg-amber-50 text-amber-700"
                          : "bg-secondary text-muted-foreground"
                    }`;

                    if (!onSkillClick) {
                      return (
                        <span key={skill} className={chipClass}>
                          {skill}
                        </span>
                      );
                    }

                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => onSkillClick(skill)}
                        title={`「${skill}」を持つサポカを検索`}
                        className={`${chipClass} cursor-pointer transition hover:ring-2 hover:ring-ring focus:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                  {sortedSkills.length > 12 ? (
                    <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      +{sortedSkills.length - 12}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}

          {remainingCount > 0 ? (
            <button
              type="button"
              onClick={() => setPagination({ key: filterKey, count: visibleCount + VISIBLE_STEP })}
              className="material-button-secondary mt-1 w-full rounded-md py-2 text-xs font-semibold transition"
            >
              さらに表示（残り {remainingCount}枚）
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
