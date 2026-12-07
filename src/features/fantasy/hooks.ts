import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { sessionEnded } from "@/lib/api/authentication";
import { useAuth } from "@/providers/auth-provider";
import { fantasyApi } from "./api";
import { isConflict } from "./format";
import { fantasyKeys } from "./keys";
import type {
  FantasyEntryPoints,
  FantasyInvitationInput,
  FantasyPlayerPricingItem,
  FantasyPoolFilters,
  FantasyPublishResult,
  FantasyRoundEdit,
  FantasyRoundInput,
  FantasyRulesInput,
  Page,
  SaveSquadInput,
  ScoringDrainResult,
} from "./types";

const pendingInterval = 15_000;

function nextPage(last: Page<unknown>) {
  return last.data.length === last.pageSize ? last.page + 1 : undefined;
}

function hasPendingPoints(data?: { pointsPending: boolean; matches?: FantasyEntryPoints["matches"] }) {
  return Boolean(
    data?.pointsPending || data?.matches?.some((match) => match.recalculationPending),
  );
}

function scoringKeys(userId: string, tournamentId: string) {
  return [
    fantasyKeys.points(userId, tournamentId),
    fantasyKeys.standings(userId, tournamentId),
    fantasyKeys.groupStandingsAll(userId, tournamentId),
    fantasyKeys.scoringRunsAll(userId, tournamentId),
  ];
}

function useScoringRefresh(
  userId: string | undefined,
  tournamentId: string | undefined,
  pending: boolean | undefined,
  updatedAt: number,
) {
  const client = useQueryClient();
  const previous = useRef<{ userId: string; tournamentId: string; pending: boolean } | null>(null);

  useEffect(() => {
    if (!userId || !tournamentId || pending === undefined) {
      previous.current = null;
      return;
    }
    const prior = previous.current;
    previous.current = { userId, tournamentId, pending };
    const wasPending = prior?.userId === userId && prior.tournamentId === tournamentId && prior.pending;
    if (wasPending === pending) return;

    // Refresh older sibling views when scoring begins or finishes. Each active
    // view polls its own data between transitions.
    for (const queryKey of scoringKeys(userId, tournamentId)) {
      void client.invalidateQueries({
        queryKey,
        predicate: (query) => query.state.dataUpdatedAt < updatedAt,
      }, { cancelRefetch: false });
    }
  }, [client, pending, tournamentId, updatedAt, userId]);
}

function useFantasyAccount() {
  const { session } = useAuth();
  return session.status === "signed-in" ? session.user?.id : undefined;
}

export function useFantasySetup(leagueId?: string, tournamentId?: string) {
  const userId = useFantasyAccount();
  return useQuery({
    queryKey: fantasyKeys.setup(userId, tournamentId, leagueId),
    queryFn: userId && leagueId && tournamentId
      ? ({ signal }) => fantasyApi.setup(leagueId, tournamentId, signal)
      : skipToken,
  });
}

export function useFantasyScoringRuns(leagueId?: string, tournamentId?: string, enabled = true) {
  const userId = useFantasyAccount();
  return useQuery({
    queryKey: fantasyKeys.scoringRuns(userId, tournamentId, leagueId),
    queryFn: enabled && userId && leagueId && tournamentId
      ? ({ signal }) => fantasyApi.scoringRuns(leagueId, tournamentId, signal)
      : skipToken,
    refetchInterval: ({ state }) =>
      state.data?.data.some((run) => run.status === "pending" || run.status === "running")
        ? pendingInterval
        : false,
  });
}

export function useFantasyOverview(tournamentId?: string, enabled = true) {
  const userId = useFantasyAccount();
  return useQuery({
    queryKey: fantasyKeys.overview(userId, tournamentId),
    queryFn: enabled && userId && tournamentId
      ? ({ signal }) => fantasyApi.overview(tournamentId, signal)
      : skipToken,
  });
}

export function useFantasyPool(tournamentId?: string, filters: FantasyPoolFilters = {}, enabled = true) {
  const userId = useFantasyAccount();
  return useInfiniteQuery({
    queryKey: fantasyKeys.pool(userId, tournamentId, filters),
    initialPageParam: 1,
    queryFn: enabled && userId && tournamentId
      ? ({ pageParam, signal }) => fantasyApi.pool(tournamentId, pageParam, filters, signal)
      : skipToken,
    getNextPageParam: nextPage,
  });
}

export function useFantasyEntry(tournamentId?: string, roundId?: string, enabled = true) {
  const userId = useFantasyAccount();
  return useQuery({
    queryKey: fantasyKeys.entry(userId, tournamentId, roundId),
    queryFn: enabled && userId && tournamentId
      ? ({ signal }) => fantasyApi.entry(tournamentId, roundId, signal)
      : skipToken,
  });
}

export function useFantasyTransfers(tournamentId?: string, enabled = true) {
  const userId = useFantasyAccount();
  return useInfiniteQuery({
    queryKey: fantasyKeys.transfers(userId, tournamentId),
    initialPageParam: 1,
    queryFn: enabled && userId && tournamentId
      ? ({ pageParam, signal }) => fantasyApi.transfers(tournamentId, pageParam, signal)
      : skipToken,
    getNextPageParam: nextPage,
  });
}

export function useFantasyPoints(tournamentId?: string, enabled = true) {
  const userId = useFantasyAccount();
  const query = useQuery({
    queryKey: fantasyKeys.points(userId, tournamentId),
    queryFn: enabled && userId && tournamentId
      ? ({ signal }) => fantasyApi.points(tournamentId, signal)
      : skipToken,
    refetchInterval: ({ state }) => hasPendingPoints(state.data) ? pendingInterval : false,
  });
  useScoringRefresh(
    userId, tournamentId, enabled && query.data ? hasPendingPoints(query.data) : undefined, query.dataUpdatedAt,
  );
  return query;
}

export function useFantasyStandings(tournamentId?: string, enabled = true) {
  const userId = useFantasyAccount();
  const query = useInfiniteQuery({
    queryKey: fantasyKeys.standings(userId, tournamentId),
    initialPageParam: 1,
    queryFn: enabled && userId && tournamentId
      ? ({ pageParam, signal }) => fantasyApi.standings(tournamentId, pageParam, signal)
      : skipToken,
    getNextPageParam: nextPage,
    refetchInterval: ({ state }) => hasPendingPoints(state.data?.pages[0]) ? pendingInterval : false,
  });
  useScoringRefresh(
    userId, tournamentId, enabled ? query.data?.pages[0]?.pointsPending : undefined, query.dataUpdatedAt,
  );
  return query;
}

export function useFantasyGroups(tournamentId?: string, enabled = true) {
  const userId = useFantasyAccount();
  return useInfiniteQuery({
    queryKey: fantasyKeys.groups(userId, tournamentId),
    initialPageParam: 1,
    queryFn: enabled && userId && tournamentId
      ? ({ pageParam, signal }) => fantasyApi.groups(tournamentId, pageParam, signal)
      : skipToken,
    getNextPageParam: nextPage,
  });
}

export function useFantasyGroupStandings(tournamentId?: string, groupId?: string, enabled = true) {
  const userId = useFantasyAccount();
  const query = useInfiniteQuery({
    queryKey: fantasyKeys.groupStandings(userId, tournamentId, groupId),
    initialPageParam: 1,
    queryFn: enabled && userId && tournamentId && groupId
      ? ({ pageParam, signal }) => fantasyApi.groupStandings(tournamentId, groupId, pageParam, signal)
      : skipToken,
    getNextPageParam: nextPage,
    refetchInterval: ({ state }) => hasPendingPoints(state.data?.pages[0]) ? pendingInterval : false,
  });
  useScoringRefresh(
    userId, tournamentId, enabled ? query.data?.pages[0]?.pointsPending : undefined, query.dataUpdatedAt,
  );
  return query;
}

export function useFantasyInvitations(tournamentId?: string, groupId?: string, enabled = true) {
  const userId = useFantasyAccount();
  return useQuery({
    queryKey: fantasyKeys.groupInvitations(userId, tournamentId, groupId),
    queryFn: enabled && userId && tournamentId && groupId
      ? ({ signal }) => fantasyApi.invitations(tournamentId, groupId, signal)
      : skipToken,
  });
}

function useFantasyMutation<Input, Result>(
  scope: QueryKey,
  save: (input: Input) => Promise<Result>,
  affectedKeys: (userId: string, result: Result) => QueryKey[],
  conflictKey?: (userId: string) => QueryKey,
) {
  const client = useQueryClient();
  const { session, controller } = useAuth();
  const userId = session.user?.id;

  function isCurrentAccount(id?: string): id is string {
    const current = controller.store.getState();
    return !!id && current.status === "signed-in" && current.user?.id === id;
  }

  return useMutation({
    mutationKey: ["fantasy-write", userId, ...scope],
    mutationFn: (input: Input) => {
      if (!isCurrentAccount(userId)) throw sessionEnded();
      return save(input);
    },
    onSuccess: async (result) => {
      if (!isCurrentAccount(userId)) return;
      await Promise.all(affectedKeys(userId, result).map((queryKey) =>
        client.invalidateQueries({ queryKey }),
      ));
    },
    onError: async (error) => {
      if (conflictKey && isConflict(error) && isCurrentAccount(userId)) {
        await client.invalidateQueries({ queryKey: conflictKey(userId) });
      }
    },
  });
}

function useSetupMutation<Input, Result>(
  action: string,
  leagueId: string,
  tournamentId: string,
  save: (input: Input) => Promise<Result>,
  relatedKeys?: (userId: string) => QueryKey[],
) {
  return useFantasyMutation(
    [tournamentId, leagueId, action],
    save,
    (userId) => [
      fantasyKeys.setup(userId, tournamentId, leagueId),
      ...(relatedKeys?.(userId) ?? []),
    ],
  );
}

export function useSaveFantasyRules(leagueId: string, tournamentId: string) {
  return useSetupMutation("rules", leagueId, tournamentId, (input: FantasyRulesInput) =>
    fantasyApi.saveRules(leagueId, tournamentId, input),
  );
}

export function useCreateFantasyRound(leagueId: string, tournamentId: string) {
  return useSetupMutation(
    "create-round", leagueId, tournamentId,
    (input: FantasyRoundInput) => fantasyApi.createRound(leagueId, tournamentId, input),
    (userId) => [fantasyKeys.overview(userId, tournamentId), fantasyKeys.entryAll(userId, tournamentId)],
  );
}

export function useEditFantasyRound(leagueId: string, tournamentId: string) {
  return useSetupMutation(
    "edit-round", leagueId, tournamentId,
    ({ roundId, input }: { roundId: string; input: FantasyRoundEdit }) =>
      fantasyApi.editRound(leagueId, tournamentId, roundId, input),
    (userId) => [fantasyKeys.overview(userId, tournamentId), fantasyKeys.entryAll(userId, tournamentId)],
  );
}

export function useDeleteFantasyRound(leagueId: string, tournamentId: string) {
  return useSetupMutation(
    "delete-round", leagueId, tournamentId,
    (roundId: string) => fantasyApi.deleteRound(leagueId, tournamentId, roundId),
    (userId) => [fantasyKeys.overview(userId, tournamentId), fantasyKeys.entryAll(userId, tournamentId)],
  );
}

export function useAssignFantasyFixtureRound(leagueId: string, tournamentId: string) {
  return useSetupMutation(
    "assign-fixture", leagueId, tournamentId,
    ({ fixtureId, roundId }: { fixtureId: string; roundId: string | null }) =>
      fantasyApi.assignFixtureRound(leagueId, tournamentId, fixtureId, roundId),
    (userId) => [["staff-schedule", userId, leagueId, tournamentId]],
  );
}

export function useUpdateFantasyPlayers(leagueId: string, tournamentId: string) {
  return useSetupMutation(
    "players", leagueId, tournamentId,
    (players: FantasyPlayerPricingItem[]) => fantasyApi.updatePlayers(leagueId, tournamentId, players),
    (userId) => [
      fantasyKeys.poolAll(userId, tournamentId),
      ["match-setup", userId, `/leagues/${leagueId}/tournaments/${tournamentId}/players`],
      ["match-setup", userId, `/leagues/${leagueId}/tournaments/${tournamentId}/players/count`],
    ],
  );
}

export function usePublishFantasy(leagueId: string, tournamentId: string) {
  return useFantasyMutation<void, FantasyPublishResult>(
    [tournamentId, leagueId, "publish"],
    () => fantasyApi.publish(leagueId, tournamentId),
    (userId) => [fantasyKeys.tournament(userId, tournamentId)],
  );
}

export function useDrainFantasyScoringRuns(leagueId: string, tournamentId: string) {
  return useFantasyMutation<void, ScoringDrainResult>(
    [tournamentId, leagueId, "drain-scoring"],
    () => fantasyApi.drainScoringRuns(leagueId, tournamentId),
    (userId) => scoringKeys(userId, tournamentId),
  );
}

export function useSaveFantasySquad(tournamentId: string) {
  return useFantasyMutation(
    [tournamentId, "save-squad"],
    (input: SaveSquadInput) => fantasyApi.saveSquad(tournamentId, input),
    (userId) => [
      fantasyKeys.overview(userId, tournamentId),
      fantasyKeys.entryAll(userId, tournamentId),
      fantasyKeys.transfers(userId, tournamentId),
      fantasyKeys.standings(userId, tournamentId),
      fantasyKeys.groups(userId, tournamentId),
      fantasyKeys.groupStandingsAll(userId, tournamentId),
    ],
    (userId) => fantasyKeys.entryAll(userId, tournamentId),
  );
}

export function useCreateFantasyGroup(tournamentId: string) {
  return useFantasyMutation(
    [tournamentId, "create-group"],
    (name: string) => fantasyApi.createGroup(tournamentId, name),
    (userId, group) => [
      fantasyKeys.groups(userId, tournamentId),
      fantasyKeys.groupStandings(userId, tournamentId, group.id),
    ],
  );
}

export function useCreateFantasyInvitation(tournamentId: string, groupId: string) {
  return useFantasyMutation(
    [tournamentId, groupId, "create-invitation"],
    (input: FantasyInvitationInput) => fantasyApi.createInvitation(tournamentId, groupId, input),
    (userId) => [fantasyKeys.groupInvitations(userId, tournamentId, groupId)],
  );
}

export function useRevokeFantasyInvitation(tournamentId: string, groupId: string) {
  return useFantasyMutation(
    [tournamentId, groupId, "revoke-invitation"],
    (invitationId: string) => fantasyApi.revokeInvitation(tournamentId, groupId, invitationId),
    (userId) => [fantasyKeys.groupInvitations(userId, tournamentId, groupId)],
  );
}

export function useRedeemFantasyInvitation() {
  return useFantasyMutation(
    ["redeem-invitation"],
    (token: string) => fantasyApi.redeemInvitation(token),
    (userId, result) => [
      fantasyKeys.groups(userId, result.tournamentId),
      fantasyKeys.groupStandings(userId, result.tournamentId, result.groupId),
      fantasyKeys.groupInvitations(userId, result.tournamentId, result.groupId),
    ],
  );
}
