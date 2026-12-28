import nonFactorSkills from "../data/non_factor_skills.json";
import factorSkillAliases from "../data/factor_skill_aliases.json";
import { SupportCard, UsageMode } from "./types";

const NON_FACTOR_SKILLS = new Set(nonFactorSkills as string[]);
const FACTOR_SKILL_ALIASES = factorSkillAliases as Record<string, string>;
const DOUBLE_CIRCLE = "\u25ce";
const SINGLE_CIRCLE = "\u25cb";

export type PreparedCardItem = {
  card: SupportCard;
  score: number;
  skills: string[];
  sortedSkills: string[];
  superHitCount: number;
  recommendedHitCount: number;
};

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function uniqueSkills(skills: string[]) {
  return Array.from(new Set(skills.filter(Boolean)));
}

export function isFactorSkill(skill: string) {
  return !skill.includes(DOUBLE_CIRCLE) && !NON_FACTOR_SKILLS.has(skill);
}

export function normalizeFactorSkill(skill: string) {
  const lowerSkill = FACTOR_SKILL_ALIASES[skill] || skill;
  return lowerSkill.replaceAll(DOUBLE_CIRCLE, SINGLE_CIRCLE);
}

export function filterSkillsForUsageMode(
  skills: string[],
  usageMode: UsageMode
) {
  const unique = uniqueSkills(skills);
  return usageMode === "factor"
    ? uniqueSkills(unique.map(normalizeFactorSkill).filter(isFactorSkill))
    : unique;
}

export function getCardSkills(
  card: SupportCard,
  usageMode: UsageMode = "training"
) {
  const skills =
    usageMode === "factor"
      ? card.factor_skills || card.skills || []
      : card.training_skills || [
          ...(card.skills || []),
          ...(card.rare_skills || []),
          ...(card.gold_skills || []),
        ];

  return filterSkillsForUsageMode(skills, usageMode);
}

export function scoreCard(
  card: SupportCard,
  missingSuperSkills: string[] | Set<string>,
  missingRecommendedSkills: string[] | Set<string>,
  usageMode: UsageMode = "factor"
) {
  const superSet =
    missingSuperSkills instanceof Set
      ? missingSuperSkills
      : new Set(missingSuperSkills);
  const recommendedSet =
    missingRecommendedSkills instanceof Set
      ? missingRecommendedSkills
      : new Set(missingRecommendedSkills);
  const goldSkills = new Set([
    ...(card.rare_skills || []),
    ...(card.gold_skills || []),
  ]);

  return getCardSkills(card, usageMode).reduce((score, skill) => {
    const goldBonus = usageMode === "training" && goldSkills.has(skill) ? 2 : 0;
    if (superSet.has(skill)) return score + 3 + goldBonus;
    if (recommendedSet.has(skill)) return score + 1 + goldBonus;
    return score;
  }, 0);
}

export function prepareCardItem(
  card: SupportCard,
  missingSuperSet: Set<string>,
  missingRecommendedSet: Set<string>,
  usageMode: UsageMode
): PreparedCardItem {
  const skills = getCardSkills(card, usageMode);
  const goldSkills =
    usageMode === "training"
      ? new Set([...(card.rare_skills || []), ...(card.gold_skills || [])])
      : null;

  let score = 0;
  const superHits: string[] = [];
  const recHits: string[] = [];
  const others: string[] = [];

  for (const skill of skills) {
    const goldBonus = goldSkills?.has(skill) ? 2 : 0;
    if (missingSuperSet.has(skill)) {
      score += 3 + goldBonus;
      superHits.push(skill);
    } else if (missingRecommendedSet.has(skill)) {
      score += 1 + goldBonus;
      recHits.push(skill);
    } else {
      others.push(skill);
    }
  }

  return {
    card,
    score,
    skills,
    sortedSkills: [...superHits, ...recHits, ...others],
    superHitCount: superHits.length,
    recommendedHitCount: recHits.length,
  };
}

export function getTypeStyle(type: string) {
  if (type.includes("スピード")) {
    return {
      label: "スピード",
      icon: "S",
      bg: "bg-sky-50",
      text: "text-sky-700",
      border: "border-sky-200",
    };
  }
  if (type.includes("スタミナ")) {
    return {
      label: "スタミナ",
      icon: "St",
      bg: "bg-orange-50",
      text: "text-orange-700",
      border: "border-orange-200",
    };
  }
  if (type.includes("パワー")) {
    return {
      label: "パワー",
      icon: "P",
      bg: "bg-rose-50",
      text: "text-rose-700",
      border: "border-rose-200",
    };
  }
  if (type.includes("根性")) {
    return {
      label: "根性",
      icon: "G",
      bg: "bg-red-50",
      text: "text-red-700",
      border: "border-red-200",
    };
  }
  if (type.includes("賢さ")) {
    return {
      label: "賢さ",
      icon: "W",
      bg: "bg-emerald-50",
      text: "text-emerald-700",
      border: "border-emerald-200",
    };
  }
  return {
    label: type,
    icon: "F",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-200",
  };
}
