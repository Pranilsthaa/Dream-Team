import { create } from "zustand";

export type PendingFantasyInvite = {
  token: string;
  accountId?: string;
  squadTournamentId?: string;
};

export const usePendingFantasyInvite = create<{ pending: PendingFantasyInvite | null }>(() => ({ pending: null }));

export function continueInviteAfterSquad(tournamentId: string, accountId?: string) {
  const { pending } = usePendingFantasyInvite.getState();
  if (!pending || pending.accountId !== accountId || pending.squadTournamentId !== tournamentId) return false;
  usePendingFantasyInvite.setState({ pending: { token: pending.token, accountId } });
  return true;
}
