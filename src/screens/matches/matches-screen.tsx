import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import {
  usePublicSchedule,
  type Fixture,
  type ScheduleFilter,
} from "@/features/leagues/schedule";
import { matchResultLabel, oversLabel } from "@/features/leagues/scoring";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { QueryState } from "@/screens/shared/query-state";
import {
  Card,
  SectionHeading,
  dashboardStyles as shared,
} from "@/screens/shared/ui";
import { Link, useIsFocused } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";

const filters = {
  all: "All",
  live: "Live",
  upcoming: "Upcoming",
  completed: "Completed",
} satisfies Record<ScheduleFilter, string>;
const statuses: Record<Fixture["status"], string> = {
  upcoming: "Upcoming",
  locked: "Locked",
  live: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function MatchesScreen() {
  const { tournament } = useSpectatorTournament();
  if (!tournament) return null;

  return (
    <TournamentSchedule key={tournament.id} tournamentId={tournament.id} />
  );
}

function TournamentSchedule({ tournamentId }: { tournamentId: string }) {
  const [filter, setFilter] = useState<ScheduleFilter>("all");
  const focused = useIsFocused();
  const reducedMotion = useReducedMotion();
  const query = usePublicSchedule(
    tournamentId,
    filter,
    focused,
    filter === "upcoming" ? "asc" : "desc",
  );
  const timeZone = query.data?.pages[0]?.timezone;
  const dayFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: "full",
    timeZone,
  });
  const timeFormat = new Intl.DateTimeFormat(undefined, {
    timeStyle: "short",
    timeZone,
  });
  const groups = new Map<string, Fixture[]>();
  const seen = new Set<string>();
  for (const page of query.data?.pages ?? []) {
    for (const match of page.data) {
      if (seen.has(match.id)) continue;
      seen.add(match.id);
      const day = dayFormat.format(new Date(match.date));
      const fixtures = groups.get(day);
      if (fixtures) fixtures.push(match);
      else groups.set(day, [match]);
    }
  }

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={shared.scroll}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => {
            void query.refetch();
          }}
          tintColor={theme.colors.accent}
        />
      }
    >
      <SectionHeading>Matches</SectionHeading>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
      >
        {(Object.keys(filters) as ScheduleFilter[]).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
            onPress={() => setFilter(value)}
            style={[styles.chip, filter === value && styles.selected]}
          >
            <Text style={[styles.chipLabel, filter === value && styles.ink]}>
              {filters[value]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {!query.data ? (
        <QueryState
          loading={query.isPending && query.fetchStatus !== "paused"}
          error={query.error}
          empty="Waiting for a connection."
          retry={() => {
            void query.refetch();
          }}
        />
      ) : null}
      {query.data && query.error ? (
        <QueryState
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : null}
      {query.data && groups.size === 0 && !query.error ? (
        <QueryState
          empty={
            filter === "all"
              ? "No fixtures have been scheduled yet."
              : `No ${filter} matches.`
          }
        />
      ) : null}
      <View style={styles.list}>
        {Array.from(groups, ([day, fixtures]) => (
          <View key={day} style={styles.list}>
            <Text accessibilityRole="header" style={shared.cardTitle}>
              {day}
            </Text>
            {fixtures.map((match) => {
              const result = match.officialResult;
              const resultLabel = result
                ? matchResultLabel(result, match)
                : undefined;
              const scores =
                result?.outcome === "no_result" ? undefined : result?.innings;
              const firstScore = scores?.find(
                (innings) => innings.battingTeamId === match.team1.id,
              );
              const secondScore = scores?.find(
                (innings) => innings.battingTeamId === match.team2.id,
              );
              const canOpen =
                match.status === "live" ||
                (match.hasScorecard &&
                  (match.status === "completed" || Boolean(result)));
              const card = (
                <Card style={canOpen && styles.pressableCard}>
                  <View style={styles.match}>
                    <View style={styles.team}>
                      <View
                        style={[
                          styles.teamBadge,
                          { backgroundColor: "#2f6bff" },
                        ]}
                      >
                        <Text style={styles.teamInitial}>
                          {match.team1.code || match.team1.name.slice(0, 1)}
                        </Text>
                      </View>
                      <Text style={styles.teamName}>{match.team1.name}</Text>
                      {firstScore ? (
                        <Text style={styles.score}>
                          {firstScore.runs}/{firstScore.wickets} (
                          {oversLabel(firstScore.legalBalls)} ov)
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.middle}>
                      <Text style={styles.versus}>v</Text>
                      {!resultLabel ? (
                        <Text
                          style={[
                            styles.status,
                            match.status === "live" && styles.live,
                          ]}
                        >
                          {statuses[match.status]}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.team}>
                      <View
                        style={[
                          styles.teamBadge,
                          { backgroundColor: "#d96828" },
                        ]}
                      >
                        <Text style={styles.teamInitial}>
                          {match.team2.code || match.team2.name.slice(0, 1)}
                        </Text>
                      </View>
                      <Text style={styles.teamName}>{match.team2.name}</Text>
                      {secondScore ? (
                        <Text style={styles.score}>
                          {secondScore.runs}/{secondScore.wickets} (
                          {oversLabel(secondScore.legalBalls)} ov)
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  {resultLabel ? (
                    <Text style={styles.result}>{resultLabel}</Text>
                  ) : null}
                  <View style={styles.footer}>
                    <Text style={shared.body}>Match {match.matchNumber}</Text>
                    <Text style={styles.date}>
                      {timeFormat.format(new Date(match.date))}
                    </Text>
                  </View>
                  <View style={styles.venueRow}>
                    <Text style={[shared.body, styles.venue]}>{match.venue}</Text>
                    {canOpen ? (
                      <ChevronRight size={16} color={colors.textMuted} />
                    ) : null}
                  </View>
                </Card>
              );
              return canOpen ? (
                <Link
                  key={match.id}
                  href={{
                    pathname: "/match-scorecard",
                    params: { tournamentId, fixtureId: match.id },
                  }}
                  asChild
                >
                  <Pressable
                    accessibilityLabel={`View scorecard, ${match.team1.name} vs ${match.team2.name}${resultLabel ? `, ${resultLabel}` : ""}`}
                    pressRetentionOffset={16}
                    style={styles.cardPressTarget}
                  >
                    {({ pressed }) => (
                      <>
                        <View pointerEvents="none" style={styles.cardBase} />
                        <Animated.View
                          style={{
                            transform: [{ translateY: pressed ? 3 : 0 }],
                            transitionProperty: "transform",
                            transitionDuration: reducedMotion ? 0 : theme.motion.pressDuration,
                            transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1),
                          }}
                        >
                          {card}
                        </Animated.View>
                      </>
                    )}
                  </Pressable>
                </Link>
              ) : (
                <View key={match.id}>{card}</View>
              );
            })}
          </View>
        ))}
        {query.hasNextPage ? (
          <ActionButton
            variant="secondary"
            loading={query.isFetchingNextPage}
            disabled={query.isRefetching}
            onPress={() => void query.fetchNextPage()}
          >
            More matches
          </ActionButton>
        ) : null}
      </View>
    </ScrollView>
  );
}
const { colors, fonts } = theme;
const styles = StyleSheet.create({
  filters: { flexDirection: "row", gap: 8, paddingBottom: 16 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  selected: {
    backgroundColor: colors.accent,
    borderBottomWidth: 4,
    borderBottomColor: colors.accentShadow,
  },
  chipLabel: { fontFamily: fonts.label, fontSize: 14, color: colors.textMuted },
  ink: { color: colors.ink },
  list: { gap: 12 },
  cardPressTarget: { paddingBottom: 3 },
  cardBase: {
    position: "absolute",
    top: 3,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: 16,
    backgroundColor: colors.border,
  },
  pressableCard: { borderBottomWidth: 2 },
  match: { flexDirection: "row", alignItems: "center", gap: 8 },
  team: { flex: 1, alignItems: "center", gap: 6 },
  teamBadge: {
    width: 48,
    minHeight: 46,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    padding: 4,
  },
  teamInitial: { fontFamily: fonts.display, fontSize: 19, color: "#fff" },
  teamName: {
    fontFamily: fonts.label,
    fontSize: 13,
    color: colors.text,
    textAlign: "center",
  },
  middle: { alignItems: "center", gap: 6 },
  versus: { fontFamily: fonts.display, fontSize: 26, color: colors.text },
  status: {
    fontFamily: fonts.label,
    fontSize: 11,
    color: colors.textMuted,
    backgroundColor: colors.deep,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 9,
    textTransform: "capitalize",
  },
  live: { color: colors.ink, backgroundColor: colors.accent },
  score: {
    fontFamily: fonts.label,
    color: colors.text,
    fontSize: 14,
    textAlign: "center",
  },
  result: {
    fontFamily: fonts.label,
    color: colors.accent,
    fontSize: 15,
    textAlign: "center",
    marginTop: 10,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 2,
    borderColor: colors.border,
    marginTop: 12,
    paddingTop: 10,
    marginBottom: 5,
  },
  date: {
    fontFamily: fonts.label,
    fontSize: 12,
    color: colors.accent,
    flexShrink: 1,
    textAlign: "right",
  },
  venueRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  venue: { flex: 1 },
});
