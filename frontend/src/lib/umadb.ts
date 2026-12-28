/**
 * ウマ娘DB (https://uma.pure-db.com/ja-jp/search) の searchInfo クエリを
 * ブラウザ標準の CompressionStream("gzip") で生成するユーティリティ。
 */

export const UMADB_SEARCH_BASE_URL = "https://uma.pure-db.com/ja-jp/search";

type CommonSkillFactor = {
  groupId: number;
  count: number;
  searchType: number;
  enabled: boolean;
};

type UmaDbSearchPayload = {
  gameServerCode: "japan";
  userIds: string[];
  partnerCardIds: number[];
  supportCardId: number;
  supportCardLimitBreak: number;
  excludeCardIds: number[];
  excludeCardSearchType: number;
  blueFactors: unknown[];
  redFactors: unknown[];
  greenFactors: unknown[];
  commonSkillFactors: CommonSkillFactor[];
  raceFactors: unknown[];
  scenarioFactors: unknown[];
  otherFactors: unknown[];
  whiteFactorCountConditions: unknown[];
  winCount: number;
  g1WinCount: number;
  searchCount: number;
  excludeFullFollowerUser: boolean;
  excludeArchivedChara: boolean;
  excludeInheritanceOnlyChara: boolean;
};

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function gzipString(text: string): Promise<Uint8Array> {
  const input = new TextEncoder().encode(text);
  const stream = new Blob([input])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

export function resolveSkillGroupIds(
  skillNames: string[],
  skillDbIds: Record<string, number>
): { matched: Array<{ skill: string; groupId: number }>; unmatched: string[] } {
  const seenGroupIds = new Set<number>();
  const matched: Array<{ skill: string; groupId: number }> = [];
  const unmatched: string[] = [];

  for (const skill of skillNames) {
    const normalized = skill.replaceAll("◎", "○").replaceAll("〇", "○").replaceAll("◯", "○");
    const groupId = skillDbIds[skill] ?? skillDbIds[normalized];
    if (typeof groupId === "number") {
      if (!seenGroupIds.has(groupId)) {
        seenGroupIds.add(groupId);
        matched.push({ skill, groupId });
      }
    } else {
      unmatched.push(skill);
    }
  }

  return { matched, unmatched };
}

export async function buildUmaDbSearchUrl(
  skillNames: string[],
  skillDbIds: Record<string, number>
): Promise<string> {
  const { matched } = resolveSkillGroupIds(skillNames, skillDbIds);
  if (matched.length === 0 || typeof CompressionStream === "undefined") {
    return UMADB_SEARCH_BASE_URL;
  }

  const payload: UmaDbSearchPayload = {
    gameServerCode: "japan",
    userIds: [],
    partnerCardIds: [],
    supportCardId: 0,
    supportCardLimitBreak: 4,
    excludeCardIds: [],
    excludeCardSearchType: 0,
    blueFactors: [],
    redFactors: [],
    greenFactors: [],
    commonSkillFactors: matched.map(({ groupId }) => ({
      groupId,
      count: 1,
      searchType: 0,
      enabled: true,
    })),
    raceFactors: [],
    scenarioFactors: [],
    otherFactors: [],
    whiteFactorCountConditions: [],
    winCount: 0,
    g1WinCount: 0,
    searchCount: 100,
    excludeFullFollowerUser: true,
    excludeArchivedChara: true,
    excludeInheritanceOnlyChara: false,
  };

  try {
    const compressed = await gzipString(JSON.stringify(payload));
    const encoded = encodeURIComponent(uint8ArrayToBase64(compressed));
    return `${UMADB_SEARCH_BASE_URL}?searchInfo=${encoded}`;
  } catch {
    return UMADB_SEARCH_BASE_URL;
  }
}
