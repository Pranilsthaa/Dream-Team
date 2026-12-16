import { useEffect } from "react";

import { usePublicSchedule, type Fixture } from "@/features/leagues/schedule";

export function useEditableFixture(
  tournamentId: string,
  matchId: string | undefined,
  focused: boolean,
) {
  const schedule = usePublicSchedule(
    tournamentId,
    "all",
    focused && Boolean(matchId),
  );
  const fixture = schedule.data?.pages
    .flatMap((page) => page.data)
    .find((item) => item.id === matchId);
  const { fetchNextPage, hasNextPage, isFetching, isError, isPaused } =
    schedule;

  useEffect(() => {
    if (
      focused &&
      matchId &&
      !fixture &&
      hasNextPage &&
      !isFetching &&
      !isError &&
      !isPaused
    ) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    fetchNextPage,
    fixture,
    focused,
    hasNextPage,
    isError,
    isFetching,
    isPaused,
    matchId,
  ]);

  return fixture;
}

export function fixtureOpponent(fixture: Fixture, teamId: string) {
  if (teamId === fixture.team1.id) return fixture.team2.code;
  if (teamId === fixture.team2.id) return fixture.team1.code;
}
