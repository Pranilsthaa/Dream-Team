import * as SecureStore from "expo-secure-store";
import { Platform, TurboModuleRegistry } from "react-native";
import type { MMKV } from "react-native-mmkv";

type StorageModule = typeof import("react-native-mmkv");
let preferences: MMKV | undefined;

function storage() {
  // Older development builds have SecureStore but no native Nitro module.
  if (Platform.OS !== "web" && !TurboModuleRegistry.get("NitroModules")) {
    return undefined;
  }
  if (!preferences) {
    // Load synchronously after the native check so the first render has the saved ID.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require("react-native-mmkv") as StorageModule;
    preferences = createMMKV({ id: "spectator-preferences" });
  }
  return preferences;
}

export function readTournament(userId: string) {
  const key = `tournament.${userId}`;
  try {
    const store = storage();
    const saved = store?.getString(key);
    if (saved !== undefined || Platform.OS === "web") return saved || null;
    const legacy = SecureStore.getItem(key);
    if (legacy && store) store.set(key, legacy);
    return legacy || null;
  } catch {
    return null;
  }
}

export function saveTournament(userId: string, id: string | null) {
  const key = `tournament.${userId}`;
  try {
    const store = storage();
    // An empty value also supersedes any preference from a previous build.
    if (store) store.set(key, id ?? "");
    else SecureStore.setItem(key, id ?? "");
  } catch {
    // The selection remains usable in memory if device storage is unavailable.
  }
}
