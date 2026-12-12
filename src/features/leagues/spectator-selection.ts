import { create } from "zustand";
import type { ScheduleFilter } from "./schedule";
import { readTournament, saveTournament } from "./spectator-storage";

export const useSpectatorSelection = create<{
  accountId?: string;
  id: string | null;
  filter: ScheduleFilter;
  setAccount: (accountId?: string) => void;
  select: (id: string | null) => void;
  setFilter: (filter: ScheduleFilter) => void;
}>((set, get) => ({
  id: null,
  filter: "all",
  setAccount: (accountId) =>
    set({
      accountId,
      id: accountId ? readTournament(accountId) : null,
      filter: "all",
    }),
  select: (id) => {
    const state = get();
    if (!state.accountId || id === state.id) return;
    saveTournament(state.accountId, id);
    set({ id, filter: "all" });
  },
  setFilter: (filter) => set({ filter }),
}));
