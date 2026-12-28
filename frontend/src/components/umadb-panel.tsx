"use client";

import { useMemo, useState } from "react";
import { buildUmaDbSearchUrl, resolveSkillGroupIds } from "../lib/umadb";

type UmaDbPanelProps = {
  missingSuperSkills: string[];
  missingRecommendedSkills: string[];
  coveredSkills: string[];
  skillDbIds: Record<string, number>;
};

const DEFAULT_MAX_SELECTED = 4;

export function UmaDbPanel({
  missingSuperSkills,
  missingRecommendedSkills,
  coveredSkills,
  skillDbIds,
}: UmaDbPanelProps) {
  const defaultSelected = useMemo(() => {
    const prioritized = [...missingSuperSkills, ...missingRecommendedSkills];
    const { matched } = resolveSkillGroupIds(prioritized, skillDbIds);
    return matched.slice(0, DEFAULT_MAX_SELECTED).map((m) => m.skill);
  }, [missingSuperSkills, missingRecommendedSkills, skillDbIds]);

  const defaultKey = defaultSelected.join("\u0000");
  const [selectionState, setSelectionState] = useState<{
    key: string;
    skills: string[];
  }>({ key: defaultKey, skills: defaultSelected });
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [opening, setOpening] = useState(false);

  const selectedSkills =
    selectionState.key === defaultKey ? selectionState.skills : defaultSelected;
  const selectedSet = useMemo(() => new Set(selectedSkills), [selectedSkills]);

  const toggleSkill = (skill: string) => {
    setSelectionState((prev) => {
      const base = prev.key === defaultKey ? prev.skills : defaultSelected;
      const next = base.includes(skill)
        ? base.filter((s) => s !== skill)
        : [...base, skill];
      return { key: defaultKey, skills: next };
    });
  };

  const handleOpenUmaDb = async () => {
    setOpening(true);
    try {
      const url = await buildUmaDbSearchUrl(selectedSkills, skillDbIds);
      window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setOpening(false);
    }
  };

  const handleCopy = async () => {
    if (selectedSkills.length === 0) return;
    try {
      await navigator.clipboard.writeText(selectedSkills.join(" / "));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const missingCandidates = useMemo(
    () =>
      resolveSkillGroupIds(
        [...missingSuperSkills, ...missingRecommendedSkills],
        skillDbIds
      ).matched.map((m) => m.skill),
    [missingSuperSkills, missingRecommendedSkills, skillDbIds]
  );

  const coveredCandidates = useMemo(
    () => resolveSkillGroupIds(coveredSkills, skillDbIds).matched.map((m) => m.skill),
    [coveredSkills, skillDbIds]
  );

  return (
    <div className="mt-1.5 rounded-md border border-border bg-secondary/40 px-2.5 py-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="whitespace-nowrap text-xs font-semibold text-card-foreground">
            ウマ娘DB で親を探す
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            {selectedSkills.length > 0
              ? `選択中(${selectedSkills.length}): ${selectedSkills.join(" / ")}`
              : "未選択（条件なしで開く）"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="material-button-secondary rounded-md px-2 py-1 text-[11px] font-semibold"
          >
            {expanded ? "閉じる" : "条件を微調整"}
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={selectedSkills.length === 0}
            className="material-button-secondary rounded-md px-2 py-1 text-[11px] font-semibold disabled:opacity-50"
          >
            {copied ? "コピー済 ✓" : "コピー"}
          </button>
          <button
            type="button"
            onClick={handleOpenUmaDb}
            disabled={opening}
            className="material-button-primary rounded-md px-2.5 py-1 text-[11px] font-semibold"
          >
            {opening ? "生成中..." : `ウマ娘DBで検索 (${selectedSkills.length})`}
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-2.5 space-y-2 border-t border-border pt-2">
          <p className="text-[11px] text-muted-foreground">
            ※条件を増やしすぎると 0 件になりやすいため、3〜4 個前後での検索がおすすめです。サポカでカバー済みのスキルも、重ね掛け用に選べます。
          </p>

          {missingCandidates.length > 0 ? (
            <div>
              <div className="mb-1 text-[10px] font-semibold text-rose-700">
                サポカ未カバー（優先）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {missingCandidates.map((skill) => {
                  const active = selectedSet.has(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold transition ${
                        active
                          ? "border-emerald-700 bg-emerald-600 text-white"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {coveredCandidates.length > 0 ? (
            <div>
              <div className="mb-1 text-[10px] font-semibold text-emerald-700">
                サポカでカバー済（重ね掛け用に追加可）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {coveredCandidates.map((skill) => {
                  const active = selectedSet.has(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleSkill(skill)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold transition ${
                        active
                          ? "border-emerald-700 bg-emerald-600 text-white"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
