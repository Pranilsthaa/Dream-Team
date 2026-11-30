import { useInfiniteQuery } from "@tanstack/react-query";

import { publicApiClient } from "@/lib/api/client";
import type { Page } from "./api";

type Standing = {
  rank: number;
  team: { id: string; name: string; code: string };
  played: number;
  won: number;
  lost: number;
  netRunRate: number | null;
  points: number;
};

export function useStandings(tournamentId?: string) {
  return useInfiniteQuery({
    queryKey: ["standings", tournamentId],
    enabled: Boolean(tournamentId),
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      (await publicApiClient.get<Page<Standing>>(
        `/tournaments/${tournamentId}/reports/standings`,
        { params: { page: pageParam }, signal },
      )).data,
    getNextPageParam: (last) =>
      last.data.length === last.pageSize ? last.page + 1 : undefined,
  });
}
