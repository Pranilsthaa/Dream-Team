import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { HashLoader } from "@/components/hash-loader";
import { theme } from "@/constants/theme";
import { formatPoints } from "@/features/fantasy/format";
import { useFantasyEntry } from "@/features/fantasy/hooks";
import type {
  FantasyMatchPoints,
  FantasyOverview,
} from "@/features/fantasy/types";
import { usePublicSchedule, type Fixture } from "@/features/leagues/schedule";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";

import { LineupPlaceholder } from "../cricket-ground";
import { FixtureGround } from "./fixture-ground";

function fixtureTitle(f: Fixture) {
  return f.team1.code + " v " + f.team2.code;
}

export function MatchLineup({
  overview,
  matches,
  initialMatch,
  pointsFeedback,
  focused,
  loadingPoints,
}: {
  overview: FantasyOverview;
  matches: FantasyMatchPoints[];
  initialMatch?: string;
  pointsFeedback?: ReactNode;
  focused: boolean;
  loadingPoints: boolean;
}) {
  const [selectedMatch, setSelectedMatch] = useState<string>();
  const schedule = usePublicSchedule(overview.tournamentId, "all", focused);
  const {
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isPaused,
  } = schedule;
  useEffect(() => {
    if (
      focused &&
      hasNextPage &&
      !isFetching &&
      !isFetchNextPageError &&
      !isPaused
    ) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    fetchNextPage,
    focused,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isPaused,
  ]);

  const fixtures = schedule.data?.pages.flatMap((page) => page.data) ?? [];
  const editable = overview.editableFixture;
  const live = fixtures.find((fixture) => fixture.status === "live");
  const id =
    selectedMatch ??
    initialMatch ??
    matches.at(-1)?.matchId ??
    live?.id ??
    fixtures.findLast((item) => item.status === "completed")?.id ??
    editable?.id ??
    fixtures[0]?.id;
  const fixture = fixtures.find((item) => item.id === id);
  const snapshot = matches.find((match) => match.matchId === id);
  const entry = useFantasyEntry(
    overview.tournamentId,
    id,
    focused && overview.hasEntry,
    { keepPrevious: true },
  );
  const switchingMatch = Boolean(
    selectedMatch &&
    overview.hasEntry &&
    (entry.isPending || entry.isPlaceholderData) &&
    entry.fetchStatus !== "idle",
  );
  const displayedSnapshot = entry.isPlaceholderData
    ? matches.find((match) => match.matchId === entry.data?.matchId)
    : snapshot;
  const matchNumber =
    fixture?.matchNumber ??
    snapshot?.matchNumber ??
    (editable?.id === id ? editable.matchNumber : undefined) ??
    (entry.isPlaceholderData ? undefined : entry.data?.matchNumber);
  const label =
    matchNumber != null
      ? `Match ${matchNumber}`
      : id
        ? "Match lineup"
        : "Tournament squad";
  const matchOrder = new Map<string, { matchNumber: number; date?: string }>();
  for (const match of matches) {
    matchOrder.set(match.matchId, {
      matchNumber: match.matchNumber,
      date: match.lockedAt ?? undefined,
    });
  }
  if (editable) matchOrder.set(editable.id, editable);
  for (const item of fixtures) matchOrder.set(item.id, item);
  if (id && matchNumber != null && !matchOrder.has(id)) {
    matchOrder.set(id, { matchNumber });
  }
  const ordered = Array.from(matchOrder).sort(([, a], [, b]) => {
    if (a.date && b.date) {
      return (
        Date.parse(a.date) - Date.parse(b.date) || a.matchNumber - b.matchNumber
      );
    }
    // An undated lineup follows dated fixtures in the fallback list.
    return Number(!a.date) - Number(!b.date) || a.matchNumber - b.matchNumber;
  });
  const index = ordered.findIndex(([matchId]) => matchId === id);
  const loadingSchedule = hasNextPage && !isFetchNextPageError && !isPaused;
  const previous =
    index > 0 && !loadingSchedule ? ordered[index - 1][0] : undefined;
  const next =
    index >= 0 && !loadingSchedule ? ordered[index + 1]?.[0] : undefined;
  if (
    schedule.isLoading ||
    (!initialMatch && !selectedMatch && loadingPoints)
  ) {
    return (
      <ScrollView style={shared.screen} contentContainerStyle={shared.scroll}>
        {pointsFeedback}
        <LineupPlaceholder
          loadingHeader
          startingSize={overview.ruleSet.startingSize}
          squadSize={overview.ruleSet.squadSize}
        />
      </ScrollView>
    );
  }
  const status =
    fixture?.status ?? (editable?.id === id ? "upcoming" : undefined);
  let scoreNote: string | undefined;
  if (snapshot?.recalculationPending) {
    scoreNote = "Recalculation pending";
  } else if (!snapshot) {
    if (status === "upcoming") scoreNote = "";
    else if (status === "cancelled") scoreNote = "Cancelled";
    else if (loadingPoints) scoreNote = "Loading points";
  }
  return (
    <View style={shared.screen}>
      <ScrollView contentContainerStyle={[shared.scroll, styles.content]}>
        {pointsFeedback}
        <View style={styles.matchHeader}>
          <View style={styles.matchNavigation}>
            <MatchArrow
              direction="previous"
              onPress={previous ? () => setSelectedMatch(previous) : undefined}
            />
            <View style={styles.matchHeading}>
              <Text
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                style={styles.matchTitle}
              >
                {label}
              </Text>
              {fixture ? (
                <Text style={styles.matchTeams}>
                  {fixtureTitle(fixture)}
                  {status === "live" ? " · Live" : ""}
                </Text>
              ) : null}
            </View>
            <MatchArrow
              direction="next"
              onPress={next ? () => setSelectedMatch(next) : undefined}
            />
          </View>
          {id ? (
            <View style={styles.scoreCard} accessibilityLiveRegion="polite">
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width="100%" height="100%">
                  <Defs>
                    <LinearGradient
                      id="match-score"
                      x1="0%"
                      y1="100%"
                      x2="100%"
                      y2="0%"
                    >
                      <Stop offset="0" stopColor="#8FD991" />
                      <Stop offset="1" stopColor="#E2F797" />
                    </LinearGradient>
                  </Defs>
                  <Rect width="100%" height="100%" fill="url(#match-score)" />
                </Svg>
              </View>
              <Text style={styles.score}>
                {snapshot ? formatPoints(snapshot.points) : "—"}
              </Text>
              <Text style={styles.scoreLabel}>Match points</Text>
              {scoreNote ? (
                <Text style={styles.scoreNote}>{scoreNote}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
        {loadingSchedule || (hasNextPage && isPaused) ? (
          <Text accessibilityLiveRegion="polite" style={styles.scheduleNotice}>
            {isPaused
              ? "Waiting for a connection to load matches…"
              : "Loading matches…"}
          </Text>
        ) : null}
        {schedule.error || (!id && !loadingSchedule) ? (
          <FantasyQueryState
            label="Loading matches"
            paused={!schedule.data && schedule.isPaused}
            error={schedule.error}
            empty={id ? undefined : "No published matches."}
            retry={() =>
              void (isFetchNextPageError ? fetchNextPage() : schedule.refetch())
            }
          />
        ) : null}
        <FixtureGround
          overview={overview}
          matchId={id}
          snapshot={displayedSnapshot}
          entry={entry}
          canEdit={false}
          loadingMatch={switchingMatch}
          onSelectPlayer={() => {
            if (id) setSelectedMatch(id);
          }}
        />
      </ScrollView>
      {switchingMatch ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.loaderOverlay]}
        >
          <View style={styles.loaderBadge}>
            {entry.isPaused ? (
              <Text
                accessibilityLiveRegion="polite"
                style={styles.scheduleNotice}
              >
                Waiting for a connection…
              </Text>
            ) : (
              <HashLoader
                size={20}
                color={colors.accent}
                accessibilityLabel="Loading match lineup"
              />
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function MatchArrow({
  direction,
  onPress,
}: {
  direction: "previous" | "next";
  onPress?: () => void;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        direction === "previous" ? "Previous match" : "Next match"
      }
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
    >
      <Icon size={25} color={onPress ? colors.text : "#526B59"} />
    </Pressable>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  content: { gap: 8, paddingBottom: 12 },
  loaderOverlay: { alignItems: "center", justifyContent: "center" },
  loaderBadge: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 40,
    minHeight: 40,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
    backgroundColor: colors.deep,
  },
  matchHeader: { alignItems: "center", gap: 5 },
  matchNavigation: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    maxWidth: 320,
  },
  matchHeading: { flex: 1, alignItems: "center" },
  matchTitle: {
    fontFamily: fonts.display,
    color: colors.text,
    fontSize: 29,
    textAlign: "center",
  },
  matchTeams: {
    color: colors.accent,
    fontFamily: fonts.label,
    fontSize: 15,
    textAlign: "center",
  },
  scheduleNotice: {
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: "center",
  },
  arrow: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
  arrowPressed: { backgroundColor: colors.surface },
  scoreCard: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#B1E994",
    minWidth: 132,
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 16,
    overflow: "hidden",
  },
  score: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 53,
  },
  scoreLabel: { color: colors.ink, fontFamily: fonts.label, fontSize: 15 },
  scoreNote: {
    color: "#285239",
    fontFamily: fonts.body,
    fontSize: 12,
    marginTop: 3,
  },
});
