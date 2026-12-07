import { publicApiClient, apiClient } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { Match, Page } from "./api";

type FixtureTeam = Omit<Match["team1"], "logo"> & { id: string; logo: string | null };
export type Fixture = Omit<Match, "team1" | "team2"> & {
  hasScorecard?: boolean;
  roundId?: string | null;
  team1: FixtureTeam;
  team2: FixtureTeam;
};

type SchedulePage = Page<Fixture> & {
  tournamentId: string;
  name: string;
  timezone: string;
  publishedAt: string | null;
};

export type ScheduleFilter = "all" | "live" | "upcoming" | "completed";

export function usePublicSchedule(tournamentId: string, status: ScheduleFilter, focused: boolean) {
  return useInfiniteQuery({
    queryKey: ["public-schedule", tournamentId, status],
    enabled: focused,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await publicApiClient.get<SchedulePage>(
        `/tournaments/${tournamentId}/schedule`,
        { params: { page: pageParam, status }, signal },
      );
      return data;
    },
    getNextPageParam: (last) =>
      last.data.length === last.pageSize ? last.page + 1 : undefined,
  });
}

export function useStaffSchedule(leagueId: string, tournamentId: string) {
  const { session } = useAuth();
  return useInfiniteQuery({
    queryKey: ["staff-schedule", session.user?.id, leagueId, tournamentId],
    enabled:
      Boolean(leagueId && tournamentId) && session.status === "signed-in",
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await apiClient.get<SchedulePage>(
        `/leagues/${leagueId}/tournaments/${tournamentId}/schedule`,
        { params: { page: pageParam }, signal },
      );
      return data;
    },
    getNextPageParam: (last) =>
      last.data.length === last.pageSize ? last.page + 1 : undefined,
  });
}
