import type { FantasyPoolFilters } from "./types";

// The account and tournament prefix also covers organizer reads.
const scope = (userId: string | undefined, tournamentId: string | undefined) =>
  ["fantasy", userId, tournamentId] as const;

export const fantasyKeys = {
  // Organizer
  setup: (userId?: string, tournamentId?: string, leagueId?: string) =>
    [...scope(userId, tournamentId), "setup", leagueId] as const,
  scoringRunsAll: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "scoring-runs"] as const,
  scoringRuns: (userId?: string, tournamentId?: string, leagueId?: string) =>
    [...scope(userId, tournamentId), "scoring-runs", leagueId] as const,

  // Participant
  tournament: scope,
  overview: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "overview"] as const,
  poolAll: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "pool"] as const,
  pool: (
    userId: string | undefined,
    tournamentId: string | undefined,
    filters: FantasyPoolFilters,
  ) => [...scope(userId, tournamentId), "pool", filters] as const,
  entryAll: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "entry"] as const,
  entry: (userId?: string, tournamentId?: string, matchId?: string) =>
    [...scope(userId, tournamentId), "entry", matchId ?? "current"] as const,
  transfers: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "transfers"] as const,
  points: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "points"] as const,

  // Groups & leaderboards
  standings: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "standings"] as const,
  groups: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "groups"] as const,
  groupStandingsAll: (userId?: string, tournamentId?: string) =>
    [...scope(userId, tournamentId), "group-standings"] as const,
  groupStandings: (
    userId: string | undefined,
    tournamentId: string | undefined,
    groupId: string | undefined,
  ) => [...scope(userId, tournamentId), "group-standings", groupId] as const,
  groupInvitations: (
    userId: string | undefined,
    tournamentId: string | undefined,
    groupId: string | undefined,
  ) => [...scope(userId, tournamentId), "group-invitations", groupId] as const,
};
