import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import {
  usePublicSchedule,
  type Fixture,
  type ScheduleFilter,
} from "@/features/leagues/schedule";
import { matchResultLabel, oversLabel } from "@/features/leagues/scoring";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { useSpectatorSelection } from "@/features/leagues/spectator-selection";
import { TournamentStart } from "@/screens/shared/tournament-picker";
import { QueryState } from "@/screens/shared/query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";
import { Link, useIsFocused } from "expo-router";
import { useMemo } from "react";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { CricketKit, kitColor } from "@/screens/fantasy/cricket-artwork";
import { ChevronRight, MapPin } from "lucide-react-native";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

const filters = {
  all: "All",
  live: "Live",
  upcoming: "Upcoming",
  completed: "Results",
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
  if (!tournament) return <TournamentStart matches />;

  return (
    <TournamentSchedule key={tournament.id} tournamentId={tournament.id} />
  );
}

function TournamentSchedule({ tournamentId }: { tournamentId: string }) {
  const { filter, setFilter } = useSpectatorSelection();
  const focused = useIsFocused();

  const query = usePublicSchedule(
    tournamentId,
    filter,
    focused,
    filter === "upcoming" ? "asc" : "desc",
  );
  const pullRefresh = usePullRefresh(query.refetch);
  const pages = query.data?.pages;
  const days = useMemo(() => {
    if (!pages) return [];
    const timeZone = pages[0]?.timezone;
    const dayFormat = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone,
    });
    const timeFormat = new Intl.DateTimeFormat(undefined, {
      timeStyle: "short",
      timeZone,
    });
    const groups = new Map<string, Fixture[]>();
    const seen = new Set<string>();
    for (const page of pages) {
      for (const match of page.data) {
        if (seen.has(match.id)) continue;
        seen.add(match.id);
        const day = dayFormat.format(new Date(match.date));
        const fixtures = groups.get(day);
        if (fixtures) fixtures.push(match);
        else groups.set(day, [match]);
      }
    }

    return Array.from(groups, ([day, fixtures]) => (
      <View key={day} style={styles.list}>
        <Text accessibilityRole="header" style={styles.day}>
          {day}
        </Text>
        {fixtures.map((match) => (
          <MatchCard
            key={match.id}
            match={match}
            tournamentId={tournamentId}
            time={timeFormat.format(new Date(match.date))}
          />
        ))}
      </View>
    ));
  }, [pages, tournamentId]);

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={shared.scroll}
      refreshControl={
        <RefreshControl {...pullRefresh} tintColor={theme.colors.accent} />
      }
    >
      <Text accessibilityRole="header" style={styles.heading}>
        Matches & results
      </Text>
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
      {query.data && days.length === 0 && !query.error ? (
        <View style={styles.empty}>
          <Text accessibilityLiveRegion="polite" style={styles.emptyTitle}>
            {filter === "all"
              ? "No fixtures scheduled yet"
              : filter === "completed"
                ? "No results yet"
                : `No ${filter} matches`}
          </Text>
          {filter !== "all" && (
            <ActionButton
              size="compact"
              variant="secondary"
              onPress={() => setFilter("all")}
            >
              Show all matches
            </ActionButton>
          )}
        </View>
      ) : null}
      <View style={styles.list}>
        {days}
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

function MatchCard({
  match,
  tournamentId,
  time,
}: {
  match: Fixture;
  tournamentId: string;
  time: string;
}) {
  const result = match.officialResult;
  const summary = result && matchResultLabel(result, match);
  const live = match.status === "live";
  const canOpen =
    live || (match.hasScorecard && (match.status === "completed" || !!result));
  const card = (
    <View style={styles.card}>
      <View style={styles.meta}>
        <Text style={styles.secondary}>
          Match {match.matchNumber} · {time}
        </Text>
        <Text style={[styles.status, live && styles.live]}>
          {result?.outcome === "no_result"
            ? "No result"
            : statuses[match.status]}
        </Text>
      </View>
      {[match.team1, match.team2].map((team) => {
        const score =
          result?.outcome !== "no_result"
            ? result?.innings.find((row) => row.battingTeamId === team.id)
            : undefined;
        return (
          <View key={team.id} style={styles.row}>
            <CricketKit color={kitColor(team.code)} size={29} />
            <Text style={styles.name}>{team.name}</Text>
            {score && (
              <>
                <Text style={styles.overs}>
                  {oversLabel(score.legalBalls)} ov
                </Text>
                <Text style={styles.score}>
                  {score.runs}/{score.wickets}
                </Text>
              </>
            )}
          </View>
        );
      })}
      {summary && <Text style={styles.result}>{summary}</Text>}
      <View style={styles.footer}>
        <MapPin size={14} color={colors.textMuted} />
        <Text style={[styles.secondary, styles.venue]}>{match.venue}</Text>
        {canOpen && (
          <>
            <Text style={styles.link}>
              {live ? "Live scorecard" : "Scorecard"}
            </Text>
            <ChevronRight size={16} color={colors.accent} />
          </>
        )}
      </View>
    </View>
  );
  if (!canOpen) return card;
  return (
    <Link
      href={{
        pathname: "/match-scorecard",
        params: { tournamentId, fixtureId: match.id },
      }}
      asChild
    >
      <Pressable
        accessibilityRole="link"
        style={({ pressed }) => pressed && styles.pressed}
      >
        {card}
      </Pressable>
    </Link>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  empty: { paddingVertical: 42, paddingHorizontal: 18, gap: 20 },
  emptyTitle: {
    fontFamily: fonts.label,
    fontSize: 18,
    color: colors.textMuted,
    textAlign: "center",
  },
  heading: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.text,
    marginTop: 10,
    marginBottom: 14,
  },
  filters: { flexDirection: "row", gap: 8, paddingBottom: 4 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 14,
    backgroundColor: "#213F2E",
    justifyContent: "center",
  },
  selected: { backgroundColor: colors.accent },
  chipLabel: { fontFamily: fonts.label, fontSize: 15, color: colors.text },
  ink: { color: colors.ink },
  list: { gap: 12 },
  day: {
    fontFamily: fonts.label,
    fontSize: 16,
    color: colors.textMuted,
    marginTop: 14,
  },
  card: { backgroundColor: "#213F2E", borderRadius: 18, padding: 16, gap: 10 },
  pressed: { opacity: 0.75 },
  meta: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
    flexWrap: "wrap",
    marginBottom: 2,
  },
  secondary: { fontFamily: fonts.body, color: colors.textMuted, fontSize: 14 },
  status: {
    color: colors.textMuted,
    fontFamily: fonts.label,
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  live: { color: colors.warning },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  name: { flex: 1, color: colors.text, fontFamily: fonts.label, fontSize: 16 },
  score: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 23,
    minWidth: 54,
    textAlign: "right",
  },
  overs: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  result: { fontFamily: fonts.label, fontSize: 16, color: colors.accent },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderTopWidth: 1,
    borderColor: "#365741",
    paddingTop: 11,
    marginTop: 2,
  },
  venue: { flex: 1 },
  link: { fontFamily: fonts.label, fontSize: 14, color: colors.accent },
});
