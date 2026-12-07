import { apiClient } from "@/lib/api/client";
import type { Page } from "@/features/leagues/api";
import type {
  CreatedFantasyInvitation,
  FantasyEntryPoints,
  FantasyEntrySquad,
  FantasyGroup,
  FantasyInvitation,
  FantasyInvitationInput,
  FantasyOverview,
  FantasyPlayerPricingItem,
  FantasyPoolFilters,
  FantasyPoolPlayer,
  FantasyPublishResult,
  FantasyRoundEdit,
  FantasyRoundInput,
  FantasyRulesInput,
  FantasySetup,
  FantasyStandingsPage,
  FantasyTransfer,
  RedeemInvitationResult,
  SaveSquadInput,
  ScoringDrainResult,
  ScoringRun,
} from "./types";

// The shared client already targets `<host>/api`, so paths start after it.
const organizer = (leagueId: string, tournamentId: string) =>
  `/leagues/${leagueId}/tournaments/${tournamentId}/fantasy`;
const participant = (tournamentId: string) =>
  `/tournaments/${tournamentId}/fantasy`;

const clean = <T extends Record<string, unknown>>(params: T) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  );

export const fantasyApi = {
  // ── Organizer (league owner/admin write, scorer read) ──
  async setup(leagueId: string, tournamentId: string, signal?: AbortSignal) {
    return (
      await apiClient.get<FantasySetup>(organizer(leagueId, tournamentId), {
        signal,
      })
    ).data;
  },
  async saveRules(
    leagueId: string,
    tournamentId: string,
    input: FantasyRulesInput,
  ) {
    return (
      await apiClient.put<{ id: string; version: number }>(
        `${organizer(leagueId, tournamentId)}/rules`,
        input,
      )
    ).data;
  },
  async createRound(
    leagueId: string,
    tournamentId: string,
    input: FantasyRoundInput,
  ) {
    return (
      await apiClient.post<{ id: string }>(
        `${organizer(leagueId, tournamentId)}/rounds`,
        input,
      )
    ).data;
  },
  async editRound(
    leagueId: string,
    tournamentId: string,
    roundId: string,
    input: FantasyRoundEdit,
  ) {
    await apiClient.patch(
      `${organizer(leagueId, tournamentId)}/rounds/${roundId}`,
      input,
    );
  },
  async deleteRound(leagueId: string, tournamentId: string, roundId: string) {
    await apiClient.delete(
      `${organizer(leagueId, tournamentId)}/rounds/${roundId}`,
    );
  },
  /** Pass `roundId: null` to unassign the fixture from its round. */
  async assignFixtureRound(
    leagueId: string,
    tournamentId: string,
    fixtureId: string,
    roundId: string | null,
  ) {
    await apiClient.patch(
      `${organizer(leagueId, tournamentId)}/fixtures/${fixtureId}/round`,
      { roundId },
    );
  },
  async updatePlayers(
    leagueId: string,
    tournamentId: string,
    players: FantasyPlayerPricingItem[],
  ) {
    await apiClient.patch(`${organizer(leagueId, tournamentId)}/players`, {
      players,
    });
  },
  async publish(leagueId: string, tournamentId: string) {
    return (
      await apiClient.post<FantasyPublishResult>(
        `${organizer(leagueId, tournamentId)}/publish`,
      )
    ).data;
  },
  async scoringRuns(
    leagueId: string,
    tournamentId: string,
    signal?: AbortSignal,
  ) {
    return (
      await apiClient.get<{ data: ScoringRun[] }>(
        `${organizer(leagueId, tournamentId)}/scoring-runs`,
        { signal },
      )
    ).data;
  },
  async drainScoringRuns(leagueId: string, tournamentId: string) {
    return (
      await apiClient.post<ScoringDrainResult>(
        `${organizer(leagueId, tournamentId)}/scoring-runs/drain`,
      )
    ).data;
  },

  // ── Participant ──
  async overview(tournamentId: string, signal?: AbortSignal) {
    return (
      await apiClient.get<FantasyOverview>(participant(tournamentId), {
        signal,
      })
    ).data;
  },
  async pool(
    tournamentId: string,
    page: number,
    filters: FantasyPoolFilters,
    signal?: AbortSignal,
  ) {
    return (
      await apiClient.get<Page<FantasyPoolPlayer>>(
        `${participant(tournamentId)}/players`,
        { params: clean({ page, ...filters }), signal },
      )
    ).data;
  },
  async entry(tournamentId: string, roundId?: string, signal?: AbortSignal) {
    return (
      await apiClient.get<FantasyEntrySquad>(
        `${participant(tournamentId)}/entry`,
        { params: clean({ roundId }), signal },
      )
    ).data;
  },
  async saveSquad(tournamentId: string, input: SaveSquadInput) {
    return (
      await apiClient.put<FantasyEntrySquad>(
        `${participant(tournamentId)}/entry/squad`,
        input,
      )
    ).data;
  },
  async transfers(tournamentId: string, page: number, signal?: AbortSignal) {
    return (
      await apiClient.get<Page<FantasyTransfer>>(
        `${participant(tournamentId)}/entry/transfers`,
        { params: { page }, signal },
      )
    ).data;
  },
  async points(tournamentId: string, signal?: AbortSignal) {
    return (
      await apiClient.get<FantasyEntryPoints>(
        `${participant(tournamentId)}/entry/points`,
        { signal },
      )
    ).data;
  },

  // ── Standings ──
  async standings(tournamentId: string, page: number, signal?: AbortSignal) {
    return (
      await apiClient.get<FantasyStandingsPage>(
        `${participant(tournamentId)}/standings`,
        { params: { page }, signal },
      )
    ).data;
  },
  async groupStandings(
    tournamentId: string,
    groupId: string,
    page: number,
    signal?: AbortSignal,
  ) {
    return (
      await apiClient.get<FantasyStandingsPage>(
        `${participant(tournamentId)}/groups/${groupId}/standings`,
        { params: { page }, signal },
      )
    ).data;
  },

  // ── Private groups & invitations ──
  async groups(tournamentId: string, page: number, signal?: AbortSignal) {
    return (
      await apiClient.get<Page<FantasyGroup>>(
        `${participant(tournamentId)}/groups`,
        { params: { page }, signal },
      )
    ).data;
  },
  async createGroup(tournamentId: string, name: string) {
    return (
      await apiClient.post<FantasyGroup>(`${participant(tournamentId)}/groups`, {
        name: name.trim(),
      })
    ).data;
  },
  async invitations(
    tournamentId: string,
    groupId: string,
    signal?: AbortSignal,
  ) {
    return (
      await apiClient.get<{ data: FantasyInvitation[] }>(
        `${participant(tournamentId)}/groups/${groupId}/invitations`,
        { signal },
      )
    ).data;
  },
  async createInvitation(
    tournamentId: string,
    groupId: string,
    input: FantasyInvitationInput,
  ) {
    return (
      await apiClient.post<CreatedFantasyInvitation>(
        `${participant(tournamentId)}/groups/${groupId}/invitations`,
        input,
      )
    ).data;
  },
  async revokeInvitation(
    tournamentId: string,
    groupId: string,
    invitationId: string,
  ) {
    await apiClient.delete(
      `${participant(tournamentId)}/groups/${groupId}/invitations/${invitationId}`,
    );
  },
  async redeemInvitation(token: string) {
    return (
      await apiClient.post<RedeemInvitationResult>(
        "/fantasy/invitations/redeem",
        { token: token.trim() },
      )
    ).data;
  },
};
