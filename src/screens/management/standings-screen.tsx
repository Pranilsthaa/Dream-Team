import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { useStaffSchedule } from "@/features/leagues/schedule";
import { useStandings } from "@/features/leagues/standings";
import { QueryState } from "@/screens/dashboard/query-state";
import { Card, dashboardStyles as shared } from "@/screens/dashboard/ui";
import { MatchCentreTabScroll, useMatchCentre } from "./match-centre-screen";
import { EmptyCard, PageHeader } from "./match-centre-ui";

export function StandingsScreen() {
  const { league, tournament, wide } = useMatchCentre();
  const schedule = useStaffSchedule(league.id, tournament?.id ?? "");
  const published = Boolean(schedule.data?.pages[0]?.publishedAt);
  const standings = useStandings(published ? tournament?.id : undefined);
  const teams = standings.data?.pages.flatMap((page) => page.data) ?? [];

  function refresh() {
    if (published) void standings.refetch();
    else void schedule.refetch();
  }

  return (
    <MatchCentreTabScroll
      refreshing={published ? standings.isRefetching : schedule.isRefetching}
      onRefresh={refresh}
    >
      {(activeTournament) => (
        <>
          <PageHeader
            title="Standings"
            subtitle={`${activeTournament.name} · ${activeTournament.season}`}
            wide={wide}
            action={<ActionButton size="compact" variant="secondary" onPress={refresh}>Refresh</ActionButton>}
          />
          {!published ? (
            schedule.error || !schedule.data ? (
              <QueryState
                loading={schedule.isFetching}
                error={schedule.error}
                empty="Waiting for the tournament schedule."
                retry={refresh}
              />
            ) : (
              <EmptyCard description="Standings are available after the schedule is published.">
                <ActionButton variant="secondary" onPress={() => router.navigate("/manage-matches/schedule")}>
                  Open schedule
                </ActionButton>
              </EmptyCard>
            )
          ) : (
            <>
              {standings.error || !standings.data ? (
                <QueryState
                  loading={!standings.data && standings.isFetching}
                  error={standings.error}
                  empty="Waiting for standings."
                  retry={refresh}
                />
              ) : !teams.length ? <EmptyCard description="No teams are enrolled in this tournament." /> : null}
              {teams.length ? (
                <Card style={styles.table}>
                  <View style={[styles.row, styles.header]}>
                    <Text style={[styles.heading, styles.rank]}>#</Text>
                    <Text style={[styles.heading, styles.team]}>Team</Text>
                    <Text accessibilityLabel="Played" style={[styles.heading, styles.number]}>P</Text>
                    <Text accessibilityLabel="Won" style={[styles.heading, styles.number]}>W</Text>
                    <Text accessibilityLabel="Lost" style={[styles.heading, styles.number]}>L</Text>
                    <Text accessibilityLabel="Net run rate" style={[styles.heading, styles.rate]}>NRR</Text>
                    <Text accessibilityLabel="Points" style={[styles.heading, styles.points]}>Pts</Text>
                  </View>
                  {teams.map(({ rank, team, played, won, lost, netRunRate, points }) => {
                    const rate = netRunRate === null ? "—" : `${netRunRate > 0 ? "+" : ""}${netRunRate.toFixed(3)}`;
                    return (
                      <View
                        key={team.id}
                        accessible
                        accessibilityLabel={`Rank ${rank}, ${team.name}, played ${played}, won ${won}, lost ${lost}, net run rate ${netRunRate ?? "unavailable"}, ${points} points`}
                        style={styles.row}
                      >
                        <Text style={[styles.cell, styles.rank]}>{rank}</Text>
                        <Text style={[styles.cell, styles.team]}>{team.name}</Text>
                        <Text style={[styles.cell, styles.number]}>{played}</Text>
                        <Text style={[styles.cell, styles.number]}>{won}</Text>
                        <Text style={[styles.cell, styles.number]}>{lost}</Text>
                        <Text style={[styles.cell, styles.rate]}>{rate}</Text>
                        <Text style={[styles.cell, styles.points, styles.pointsValue]}>{points}</Text>
                      </View>
                    );
                  })}
                </Card>
              ) : null}
              {standings.hasNextPage ? (
                <ActionButton variant="secondary" loading={standings.isFetchingNextPage} onPress={() => void standings.fetchNextPage()}>
                  More teams
                </ActionButton>
              ) : null}
              {teams.length ? <Text style={shared.body}>Standings reflect published match results.</Text> : null}
            </>
          )}
        </>
      )}
    </MatchCentreTabScroll>
  );
}

const styles = StyleSheet.create({
  table: { padding: 0, overflow: "hidden" },
  row: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  header: { backgroundColor: theme.colors.deep },
  heading: { color: theme.colors.textMuted, fontFamily: theme.fonts.label, fontSize: 12 },
  cell: { color: theme.colors.text, fontFamily: theme.fonts.body, fontSize: 13, fontVariant: ["tabular-nums"] },
  rank: { width: 24, textAlign: "center" },
  team: { flex: 1, minWidth: 0, paddingHorizontal: 4 },
  number: { width: 28, textAlign: "center" },
  rate: { minWidth: 55, textAlign: "center" },
  points: { width: 34, textAlign: "center" },
  pointsValue: { color: theme.colors.accent, fontFamily: theme.fonts.label },
});
