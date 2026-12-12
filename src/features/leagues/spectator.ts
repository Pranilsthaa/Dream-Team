import { useInfiniteQuery } from "@tanstack/react-query";
import { useSpectatorSelection } from "./spectator-selection";

import { publicApiClient } from "@/lib/api/client";
import type { Page } from "./api";

type Tournament = {
  id: string;
  name: string;
  leagueName: string;
  season: string;
  timezone: string;
};
export function useSpectatorTournament() {
  const id = useSpectatorSelection((state) => state.id);
  const select = useSpectatorSelection((state) => state.select);
  const query = useInfiniteQuery({
    queryKey: ["public-tournaments"],
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      (
        await publicApiClient.get<Page<Tournament>>("/tournaments", {
          params: { page: pageParam },
          signal,
        })
      ).data,
    getNextPageParam: (page) =>
      page.data.length === page.pageSize ? page.page + 1 : undefined,
  });
  const tournaments = query.data?.pages.flatMap((page) => page.data) ?? [];
  const selected = tournaments.find((item) => item.id === id);
  return {
    query,
    tournaments,
    tournament: selected,
    select,
  };
}
