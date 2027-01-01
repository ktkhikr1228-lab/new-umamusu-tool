"use client";

import { STRATEGY_ORDER } from "../lib/strategies";
import { UsageMode } from "../lib/types";
import { cn } from "../lib/utils";

const CONTACT_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfGUiRhR6bkJ3V54ywE-D9R_s5LJKAlppjFP2qt4YWFaYucuA/viewform";

const USAGE_MODE_OPTIONS: Array<{
  value: UsageMode;
  label: string;
  shortLabel: string;
}> = [
  { value: "factor", label: "因子周回", shortLabel: "周回" },
  { value: "training", label: "本育成", shortLabel: "本番" },
];

type RaceHeaderProps = {
  raceOptions: string[];
  selectedRace: string;
  onRaceChange: (race: string) => void;
  availableStrategies: Set<string>;
  effectiveStrategy: string;
  onStrategyChange: (strategy: string) => void;
  usageMode: UsageMode;
  onUsageModeChange: (mode: UsageMode) => void;
  /** スマホ向けの縦積みレイアウトで表示する */
  compact?: boolean;
};

type PartProps<Keys extends keyof RaceHeaderProps> = Pick<RaceHeaderProps, Keys> & {
  compact: boolean;
};

function RaceSelect({
  raceOptions,
  selectedRace,
  onRaceChange,
  compact,
}: PartProps<"raceOptions" | "selectedRace" | "onRaceChange">) {
  return (
    <div className="relative min-w-0">
      <select
        value={selectedRace}
        onChange={(event) => onRaceChange(event.target.value)}
        className={
          compact
            ? "h-9 w-full min-w-0 appearance-none truncate whitespace-nowrap rounded-md border border-input bg-card px-3 pr-8 text-sm font-medium outline-none focus:ring-2 focus:ring-ring"
            : "w-full min-w-0 appearance-none truncate whitespace-nowrap rounded-md border border-input bg-card px-3 py-1.5 pr-8 text-sm font-medium outline-none focus:ring-2 focus:ring-ring md:w-[220px] lg:w-[260px]"
        }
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
  );
}

function StrategyTabs({
  selectedRace,
  availableStrategies,
  effectiveStrategy,
  onStrategyChange,
  compact,
}: PartProps<
  "selectedRace" | "availableStrategies" | "effectiveStrategy" | "onStrategyChange"
>) {
  if (!selectedRace) {
    return (
      <span
        className={cn(
          compact ? "block rounded-md" : "rounded-lg",
          "bg-secondary px-3 py-1.5 text-xs font-medium text-muted-foreground"
        )}
      >
        脚質なし
      </span>
    );
  }

  return (
    <div
      className={cn(
        "grid",
        compact ? "w-full" : "w-[280px] shrink-0",
        "grid-cols-4 rounded-md border border-border bg-secondary p-0.5"
      )}
    >
      {STRATEGY_ORDER.map((option) => {
        const isAvailable = availableStrategies.has(option);
        const isActive = effectiveStrategy === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => {
              if (isAvailable) onStrategyChange(option);
            }}
            disabled={!isAvailable}
            title={isAvailable ? option : `${option}は準備中です`}
            className={cn(
              compact ? "min-h-8 rounded px-1.5 py-0.5" : "min-h-9 rounded px-2 py-1",
              "text-xs font-medium transition",
              isActive
                ? "material-tab-active text-card-foreground"
                : isAvailable
                  ? "text-muted-foreground hover:text-foreground"
                  : "cursor-not-allowed text-muted-foreground/45"
            )}
          >
            <span className="block leading-tight">{option}</span>
            {!isAvailable ? (
              <span
                className={cn(
                  "block whitespace-nowrap",
                  compact ? "text-[9px]" : "text-[10px]",
                  "font-normal leading-tight"
                )}
              >
                準備中
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function UsageModeToggle({
  usageMode,
  onUsageModeChange,
  compact,
}: PartProps<"usageMode" | "onUsageModeChange">) {
  return (
    <div className="flex shrink-0 rounded-md border border-border bg-secondary p-0.5">
      {USAGE_MODE_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onUsageModeChange(option.value)}
          className={cn(
            compact ? "min-w-[48px]" : "min-w-[72px]",
            "whitespace-nowrap rounded",
            compact ? "px-2" : "px-3",
            "py-1 text-xs font-semibold transition",
            usageMode === option.value
              ? "material-tab-active text-card-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {compact ? option.shortLabel : option.label}
        </button>
      ))}
    </div>
  );
}

function ContactLink({ compact }: { compact: boolean }) {
  return (
    <a
      href={CONTACT_FORM_URL}
      target="_blank"
      rel="noreferrer"
      className={
        compact
          ? "material-button-secondary flex min-w-[56px] items-center justify-center whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
          : "material-button-secondary flex min-w-[96px] items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition"
      }
    >
      {compact ? "要望" : "不具合・要望"}
    </a>
  );
}

export function RaceHeader({ compact = false, ...props }: RaceHeaderProps) {
  const raceSelect = <RaceSelect {...props} compact={compact} />;
  const strategyTabs = <StrategyTabs {...props} compact={compact} />;
  const usageModeToggle = <UsageModeToggle {...props} compact={compact} />;
  const contactLink = <ContactLink compact={compact} />;

  if (compact) {
    return (
      <header className="flex-shrink-0 border-b border-border bg-card px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="whitespace-nowrap text-sm font-semibold text-card-foreground">
            目標条件
          </h1>
          {contactLink}
        </div>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          {raceSelect}
          {usageModeToggle}
        </div>
        <div className="mt-2">{strategyTabs}</div>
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
            {raceSelect}
            {strategyTabs}
          </div>
          {usageModeToggle}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {contactLink}
        </div>
      </div>
    </header>
  );
}
