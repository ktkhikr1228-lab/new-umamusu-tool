"use client";

import type { DragEvent } from "react";
import { getCardSkills, getTypeStyle } from "../lib/utils";
import { SupportCard, UsageMode } from "../lib/types";

type DeckSlotProps = {
  card?: SupportCard;
  slotIndex: number;
  allTargetSkills: string[];
  usageMode: UsageMode;
  onRemove: () => void;
  fillHeight?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDragStart?: () => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDrop?: () => void;
  onDragEnd?: () => void;
};

export function DeckSlot({
  card,
  slotIndex,
  allTargetSkills,
  usageMode,
  onRemove,
  fillHeight = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: DeckSlotProps) {
  const heightClass = fillHeight ? "h-full min-h-0" : "h-[164px]";
  if (!card) {
    return (
      <div
        onDragOver={onDragOver}
        onDrop={onDrop}
        className={`flex ${heightClass} flex-col items-center justify-center rounded-md border border-dashed bg-secondary/70 text-muted-foreground transition ${
          isDragOver ? "border-primary ring-2 ring-primary/40" : "border-border"
        }`}
      >
        <span className="text-3xl font-light">{slotIndex + 1}</span>
        <span className="text-xs font-medium">空き枠</span>
      </div>
    );
  }

  const style = getTypeStyle(card.type);
  const targetSet = new Set(allTargetSkills);
  const rawSkills = getCardSkills(card, usageMode);
  const sortedSkills = [
    ...rawSkills.filter((skill) => targetSet.has(skill)),
    ...rawSkills.filter((skill) => !targetSet.has(skill)),
  ];

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`flex ${heightClass} cursor-grab flex-col rounded-md border bg-card p-2.5 transition active:cursor-grabbing ${style.border} ${
        isDragging ? "opacity-45" : ""
      } ${isDragOver ? "ring-2 ring-primary/60" : ""}`}
    >
      <div className="mb-1 flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${style.bg} ${style.text}`}
          >
            {card.type}
          </span>
          <span className="truncate text-[10px] font-semibold text-muted-foreground">
            {card.rarity}
          </span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${card.name}を編成から外す`}
          className="material-button-danger shrink-0 cursor-pointer rounded px-2 py-0.5 text-[10px] font-semibold leading-tight transition"
        >
          外す
        </button>
      </div>
      <div className="line-clamp-2 text-[13px] font-semibold leading-snug text-card-foreground">
        {card.name}
      </div>
      <div className="custom-scrollbar mt-1.5 min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="flex flex-wrap gap-1">
          {sortedSkills.map((skill) => {
            const target = targetSet.has(skill);
            return (
              <span
                key={skill}
                className={
                  target
                    ? "rounded bg-emerald-600 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-white"
                    : "rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium leading-tight text-muted-foreground"
                }
              >
                {skill}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
