import { useEffect, useState } from "react";
import type { MMKV } from "react-native-mmkv";

import type { StaffScorecard } from "./scoring";
import type { OfflineAction } from "./offline-scorecard";

export type OfflineScoringDraft = {
  base: StaffScorecard;
  actions: OfflineAction[];
  pendingCount: number;
};

type LoadedDraft = {
  key: string;
  storage?: MMKV;
  draft: OfflineScoringDraft | null;
};

let store: MMKV | undefined;

async function openStore() {
  if (store) return store;
  const { createMMKV } = await import("react-native-mmkv");
  return (store ??= createMMKV({ id: "offline-scoring" }));
}

export function useOfflineScoringDraft(key: string | null) {
  const [loaded, setLoaded] = useState<LoadedDraft>();

  useEffect(() => {
    if (!key) return;
    let active = true;
    void (async () => {
      try {
        const storage = await openStore();
        const value = storage.getString(key);
        const draft: OfflineScoringDraft | null = value
          ? JSON.parse(value)
          : null;
        if (active) setLoaded({ key, storage, draft });
      } catch {
        if (active) setLoaded({ key, draft: null });
      }
    })();
    return () => {
      active = false;
    };
  }, [key]);

  const current = loaded?.key === key ? loaded : undefined;

  function save(draft: OfflineScoringDraft | null) {
    if (!current?.storage)
      throw new Error("Offline storage is unavailable on this build.");
    if (draft) current.storage.set(current.key, JSON.stringify(draft));
    else current.storage.remove(current.key);
    setLoaded({ ...current, draft });
  }

  return {
    ready: !key || Boolean(current),
    available: Boolean(current?.storage),
    draft: current?.draft ?? null,
    save,
  };
}
