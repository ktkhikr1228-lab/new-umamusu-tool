/**
 * コース名（例: "東京 芝 2400m"）から、仕様上 100% 確定で発動する緑スキルを自動算出する。
 * 季節・天候・バ場状態などイベント依存の条件は含めず、コース固有の確定条件のみを返す。
 */

const LEFT_HANDED_TRACKS = new Set([
  "東京",
  "中京",
  "新潟",
  "盛岡",
  "川崎",
  "船橋",
  "浦和",
]);

const RIGHT_HANDED_TRACKS = new Set([
  "中山",
  "阪神",
  "京都",
  "札幌",
  "函館",
  "福島",
  "小倉",
  "大井",
  "門別",
]);

const TRACK_SKILL_NAMES: Record<string, string> = {
  東京: "東京レース場○",
  中山: "中山レース場○",
  阪神: "阪神レース場○",
  京都: "京都レース場○",
  中京: "中京レース場○",
  新潟: "新潟レース場○",
  札幌: "札幌レース場○",
  函館: "函館レース場○",
  福島: "福島レース場○",
  小倉: "小倉レース場○",
  大井: "大井レース場○",
  川崎: "川崎レース場○",
  船橋: "船橋レース場○",
  盛岡: "盛岡レース場○",
};

export function getCourseGuaranteedGreenSkills(raceLabel: string): string[] {
  const skills: string[] = [];
  const trimmed = (raceLabel || "").trim();
  if (!trimmed) return skills;

  for (const track of Object.keys(TRACK_SKILL_NAMES)) {
    if (trimmed.includes(track)) {
      if (LEFT_HANDED_TRACKS.has(track)) {
        skills.push("左回り○");
      } else if (RIGHT_HANDED_TRACKS.has(track)) {
        skills.push("右回り○");
      }
      skills.push(TRACK_SKILL_NAMES[track]);
      break;
    }
  }

  const distMatch = trimmed.match(/(\d{4})\s*m/i);
  if (distMatch) {
    const meters = Number.parseInt(distMatch[1], 10);
    if (Number.isFinite(meters) && meters > 0) {
      skills.push(meters % 400 === 0 ? "根幹距離○" : "非根幹距離○");
    }
  }

  return skills;
}
