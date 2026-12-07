import { apiClient } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { Page } from "./api";

export type Team = { id: string; name: string; code: string; logo: string | null };
export const cricketRoles = [
  { id: "BAT", name: "Batter" },
  { id: "BWL", name: "Bowler" },
  { id: "AR", name: "All-rounder" },
  { id: "WK", name: "Wicketkeeper" },
];
export type Player = { id: string; name: string; role: string; age: string | null };
export type Registration = Player & {
  playerId: string;
  teamId: string;
  isActive: boolean;
  price?: string | null;
};

export function tournamentPath(leagueId: string, tournamentId: string) {
  return `/leagues/${leagueId}/tournaments/${tournamentId}`;
}

export function useSetupList<T>(
  path: string,
  enabled = true,
  filters?: { teamId?: string; search?: string },
) {
  const { session } = useAuth();
  return useInfiniteQuery({
    queryKey: ["match-setup", session.user?.id, path, filters],
    enabled: enabled && session.status === "signed-in",
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      (await apiClient.get<Page<T>>(path, { params: { page: pageParam, ...filters }, signal })).data,
    getNextPageParam: (last) => last.data.length === last.pageSize ? last.page + 1 : undefined,
  });
}

export function useLineupRoster(path: string, teamId: string, enabled = true) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["match-setup", session.user?.id, path, "lineup-roster", teamId],
    enabled: enabled && session.status === "signed-in",
    queryFn: async ({ signal }) => {
      const registrations: Registration[] = [];
      let page = 1;
      for (;;) {
        const { data } = await apiClient.get<Page<Registration>>(path, {
          params: { page, teamId },
          signal,
        });
        registrations.push(...data.data);
        if (data.data.length < data.pageSize) return registrations;
        page += 1;
      }
    },
  });
}

export function useActiveRosterCount(path: string, enabled: boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["match-setup", session.user?.id, path, "active-count"],
    enabled: enabled && session.status === "signed-in",
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ count: number }>(`${path}/count`, { signal })).data.count,
  });
}

type TournamentTeamDetail = Team & { tournamentName: string; canEditRoster: boolean };

export function useTournamentTeam(path: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ["match-setup", session.user?.id, path, "team-detail"],
    enabled: session.status === "signed-in",
    refetchOnMount: "always",
    queryFn: async ({ signal }) =>
      (await apiClient.get<TournamentTeamDetail>(path, { signal })).data,
  });
}
