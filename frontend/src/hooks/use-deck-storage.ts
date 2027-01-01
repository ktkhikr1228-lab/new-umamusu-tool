"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CUSTOM_SKILLS_STORAGE_KEY,
  RACE_DECKS_STORAGE_KEY,
  emptyModeDeckStore,
  loadCustomSkillsMap,
  loadRaceDeckStoreMap,
  type CustomSkillsMap,
  type RaceDeckStoreMap,
} from "../lib/deck-storage";
import { UsageMode } from "../lib/types";

/**
 * コース×脚質(contextKey)ごとの編成と追加スキルを localStorage に自動保存する。
 * legacyContextKey は、コース別保存より前の旧形式データを引き継ぐ先のキー。
 */
export function useDeckStorage(contextKey: string, legacyContextKey: string) {
  const [raceDecksMap, setRaceDecksMap] = useState<RaceDeckStoreMap>({});
  const [customSkillsMap, setCustomSkillsMap] = useState<CustomSkillsMap>({});
  const [restored, setRestored] = useState(false);

  // 初回マウント時に復元
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setRaceDecksMap(loadRaceDeckStoreMap(legacyContextKey));
      setCustomSkillsMap(loadCustomSkillsMap());
      setRestored(true);
    });
    return () => {
      cancelled = true;
    };
  }, [legacyContextKey]);

  // 復元前の空データで上書きしないよう、復元後の変更だけを保存する
  useEffect(() => {
    if (!restored) return;
    window.localStorage.setItem(RACE_DECKS_STORAGE_KEY, JSON.stringify(raceDecksMap));
  }, [restored, raceDecksMap]);

  useEffect(() => {
    if (!restored) return;
    window.localStorage.setItem(
      CUSTOM_SKILLS_STORAGE_KEY,
      JSON.stringify(customSkillsMap)
    );
  }, [restored, customSkillsMap]);

  const modeDecks = useMemo(
    () => raceDecksMap[contextKey] || emptyModeDeckStore(),
    [contextKey, raceDecksMap]
  );

  const customSkills = useMemo(
    () => customSkillsMap[contextKey] || [],
    [contextKey, customSkillsMap]
  );

  const updateDeckIds = (
    usageMode: UsageMode,
    update: (currentIds: number[]) => number[]
  ) => {
    setRaceDecksMap((prevMap) => {
      const current = prevMap[contextKey] || emptyModeDeckStore();
      const store = current[usageMode];
      const nextIds = update(store.slots[store.active]);
      const nextStore = {
        active: store.active,
        slots: store.slots.map((slot, index) =>
          index === store.active ? nextIds : slot
        ),
      };
      return {
        ...prevMap,
        [contextKey]: { ...current, [usageMode]: nextStore },
      };
    });
  };

  const addCustomSkill = (skill: string) => {
    setCustomSkillsMap((prev) => {
      const list = prev[contextKey] || [];
      if (list.includes(skill)) return prev;
      return { ...prev, [contextKey]: [...list, skill] };
    });
  };

  const removeCustomSkill = (skill: string) => {
    setCustomSkillsMap((prev) => {
      const list = prev[contextKey] || [];
      return { ...prev, [contextKey]: list.filter((s) => s !== skill) };
    });
  };

  return { modeDecks, updateDeckIds, customSkills, addCustomSkill, removeCustomSkill };
}
