import type { MapView, Stars } from "../types";
import { mergeDemoProgress, overlayClientMap, parseDemoProgress, persistPolicy } from "../unlock";
import { demoStorageKey } from "../version";

export type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

export function presentMap(map: MapView, store: KeyValueStore): { map: MapView; warning: string | null } {
  if (map.progress_source !== "client") return { map, warning: null };
  const parsed = parseDemoProgress(store.getItem(demoStorageKey()));
  return {
    warning: parsed.warning,
    map: {
      ...map,
      levels: map.levels.map((level) => ({
        ...level,
        puzzles: overlayClientMap(level.puzzles, parsed.progress),
      })),
    },
  };
}

/** Completed demo puzzles only. Coded, judge, study, and unfinished runs write nothing. */
export function demoSave(
  store: KeyValueStore,
  mode: "coded" | "demo" | "judge_demo",
  puzzleId: string,
  stars: Stars | null,
  finished: boolean,
): void {
  if (!finished || !stars || persistPolicy(mode) !== "local") return;
  const parsed = parseDemoProgress(store.getItem(demoStorageKey()));
  const merged = mergeDemoProgress(parsed.progress, puzzleId, stars);
  store.setItem(demoStorageKey(), JSON.stringify(merged));
}
