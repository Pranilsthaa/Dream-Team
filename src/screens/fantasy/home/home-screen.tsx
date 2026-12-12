import { router, useIsFocused } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeOut, ReduceMotion } from "react-native-reanimated";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import {
  formatMultiplier,
  formatPoints,
  isNotFound,
} from "@/features/fantasy/format";
import {
  useFantasyGroups,
  useFantasyOverview,
  useFantasyPoints,
  useFantasyStandings,
} from "@/features/fantasy/hooks";
import type { FantasyOverview } from "@/features/fantasy/types";
import { useSpectatorSelection } from "@/features/leagues/spectator-selection";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { FantasyLeaguesSection } from "@/screens/fantasy/groups/fantasy-leagues-section";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import { TournamentStart } from "@/screens/shared/tournament-picker";
import {
  ArrowLeftRight,
  ChevronRight,
  Shield,
  Shirt,
  BookOpen,
} from "lucide-react-native";

function openSchedule() {
  useSpectatorSelection.getState().setFilter("all");
  router.navigate("/matches");
}

export function HomeScreen() {
  const { tournament } = useSpectatorTournament();
  return (
    <View style={shared.screen}>
      {tournament ? (
        <TournamentFantasy
          key={tournament.id}
          tournamentId={tournament.id}
          tournamentName={tournament.name}
          timezone={tournament.timezone}
        />
      ) : (
        <TournamentStart />
      )}
    </View>
  );
}

function TournamentFantasy({
  tournamentId,
  tournamentName,
  timezone,
}: {
  tournamentId: string;
  tournamentName: string;
  timezone: string;
}) {
  const focused = useIsFocused();
  const overviewQuery = useFantasyOverview(tournamentId, focused);
  const unavailable =
    isNotFound(overviewQuery.error) || overviewQuery.data?.isOpen === false;
  const overview = unavailable ? undefined : overviewQuery.data;
  const standings = useFantasyStandings(
    tournamentId,
    focused && Boolean(overview),
  );
  const groups = useFantasyGroups(tournamentId, focused && Boolean(overview));
  const points = useFantasyPoints(
    tournamentId,
    focused && Boolean(overview?.hasEntry),
  );
  const [showRules, setShowRules] = useState(false);
  const myStanding = standings.data?.pages[0]?.myStanding;
  const pointsPending =
    standings.data?.pages[0]?.pointsPending || points.data?.pointsPending;
  const recalculationPending = points.data?.matches.some(
    (match) => match.recalculationPending,
  );
  const pullRefresh = usePullRefresh(() =>
    Promise.all([
      overviewQuery.refetch(),
      overview && standings.refetch(),
      overview && groups.refetch(),
      overview?.hasEntry && points.refetch(),
    ]),
  );

  return (
    <View style={shared.screen}>
      <ScrollView
        contentContainerStyle={[shared.scroll, styles.content]}
        refreshControl={
          <RefreshControl {...pullRefresh} tintColor={theme.colors.accent} />
        }
      >
        <Text accessibilityRole="header" style={styles.heading}>
          Fantasy
        </Text>
        {unavailable ? (
          <Card style={styles.stack}>
            <Text style={shared.cardTitle}>Fantasy entries aren’t open</Text>
            <Text style={shared.body}>
              You can still follow this tournament in Matches.
            </Text>
            <ActionButton variant="secondary" onPress={openSchedule}>
              View matches
            </ActionButton>
          </Card>
        ) : (
          <>
            {(!overview && !overviewQuery.isLoading) || overviewQuery.error ? (
              <FantasyQueryState
                label="Loading fantasy dashboard"
                paused={!overviewQuery.data && overviewQuery.isPaused}
                error={overviewQuery.error}
                empty="Fantasy is unavailable."
                retry={() => overviewQuery.refetch()}
              />
            ) : null}
            {overview || overviewQuery.isLoading ? (
              <TournamentSummary
                overview={overview}
                tournamentName={tournamentName}
                rankLoading={standings.isLoading}
                pointsLoading={points.isLoading}
                timezone={timezone}
                rank={myStanding?.rank}
                points={points.data?.totalPoints ?? myStanding?.totalPoints}
                pending={
                  recalculationPending
                    ? "Recalculation pending"
                    : pointsPending
                      ? "Scoring pending"
                      : undefined
                }
                latest={points.data?.matches.at(-1)}
              />
            ) : null}
            {overview ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowRules(true)}
                  style={({ pressed }) => [
                    styles.rules,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <BookOpen size={21} color={colors.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ruleTitle}>How points work</Text>
                    <Text style={shared.body}>
                      {overview.ruleSet.scoringRules.length} scoring rules ·{" "}
                      {formatMultiplier(overview.ruleSet.captainMultiplier)}{" "}
                      captain points
                    </Text>
                  </View>
                  <ChevronRight size={19} color={colors.textMuted} />
                </Pressable>
                <FantasyLeaguesSection
                  tournamentId={tournamentId}
                  tournamentName={tournamentName}
                  groups={groups}
                  overall={standings}
                />
              </>
            ) : null}
          </>
        )}
      </ScrollView>
      <BottomSheet
        open={Boolean(overview && showRules)}
        onClose={() => setShowRules(false)}
        title="How points work"
      >
        {overview ? <PublishedRules rules={overview.ruleSet} /> : null}
      </BottomSheet>
    </View>
  );
}

function TournamentSummary({
  overview,
  tournamentName,
  timezone,
  rank,
  points,
  pending,
  latest,
  rankLoading = false,
  pointsLoading = false,
}: {
  overview?: FantasyOverview;
  tournamentName?: string;
  timezone?: string;
  rankLoading?: boolean;
  pointsLoading?: boolean;
  rank?: number;
  points?: string;
  pending?: string;
  latest?: { matchId: string; matchNumber: number; points: string };
}) {
  const fixture = overview?.editableFixture;
  const date = fixture
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: timezone,
      }).format(new Date(fixture.date))
    : null;
  if (overview && !overview.hasEntry) {
    const { squadSize, startingSize, transferLimit } = overview.ruleSet;
    const selection =
      squadSize === startingSize
        ? `Pick ${squadSize} players and name your captain.`
        : `Pick ${squadSize} players, choose ${startingSize} starters and name your captain.`;
    return (
      <View style={styles.hero}>
        <Text style={styles.kicker}>
          {fixture ? "ENTRIES OPEN" : "ENTRIES CLOSED"}
        </Text>
        <Text accessibilityRole="header" style={styles.title}>
          {fixture ? "Build your first squad" : "No upcoming matches"}
        </Text>
        <Text style={styles.heroCopy}>
          {fixture
            ? `${selection} You have ${transferLimit} ${transferLimit === 1 ? "transfer" : "transfers"} for the tournament.`
            : `Follow ${overview.tournamentName} in Matches or check the fantasy standings below.`}
        </Text>
        {fixture && (
          <Text style={shared.body}>
            Match {fixture.matchNumber} · {date} ({timezone}){"\n"}Picks lock
            when the match goes live.
          </Text>
        )}
        <ActionButton
          onPress={() =>
            fixture
              ? router.push({
                  pathname: "/squad",
                  params: { tournamentId: overview.tournamentId },
                })
              : openSchedule()
          }
        >
          {fixture ? "Build squad" : "View matches & results"}
        </ActionButton>
      </View>
    );
  }
  return (
    <View style={styles.hero}>
      <View style={styles.identity}>
        <View style={styles.crest}>
          <Shield size={30} color={theme.colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={styles.title}>
            {overview?.entryName ?? tournamentName ?? "Tournament"}
          </Text>
          {overview?.entryName ? (
            <Text style={shared.body}>{overview.tournamentName}</Text>
          ) : null}
        </View>
      </View>
      {overview?.hasEntry ? (
        <View style={styles.stats}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              rankLoading && rank == null
                ? "View overall standings, loading rank"
                : `View overall standings, rank ${rank ?? "unavailable"}`
            }
            style={styles.stat}
            onPress={() =>
              router.push({
                pathname: "/fantasy-general-standings",
                params: { tournamentId: overview.tournamentId },
              })
            }
          >
            <MetricNumber
              loading={rankLoading && rank == null}
              value={rank == null ? "—" : `#${rank}`}
            />
            <Text style={shared.body}>Rank ›</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              pointsLoading && points == null
                ? "View match points, loading total points"
                : `View match points, ${formatPoints(points, 4)} points`
            }
            onPress={() =>
              router.navigate({
                pathname: "/match-points",
                params: {
                  tournamentId: overview.tournamentId,
                  matchId: latest?.matchId,
                },
              })
            }
            style={styles.score}
          >
            <MetricNumber
              large
              loading={pointsLoading && points == null}
              value={formatPoints(points, 4)}
            />
            <Text style={styles.heroCopy}>Total points ›</Text>
          </Pressable>
          <Pressable
            disabled={!latest}
            accessibilityRole={latest ? "button" : undefined}
            accessibilityLabel={
              latest
                ? `View match ${latest.matchNumber} lineup`
                : pointsLoading
                  ? "Loading latest match points"
                  : "No scored match yet"
            }
            style={styles.stat}
            onPress={() => {
              if (latest)
                router.navigate({
                  pathname: "/match-points",
                  params: {
                    tournamentId: overview.tournamentId,
                    matchId: latest.matchId,
                  },
                });
            }}
          >
            <MetricNumber
              loading={pointsLoading && !latest}
              value={formatPoints(latest?.points)}
            />
            <Text style={shared.body}>
              {latest ? `Match ${latest.matchNumber} ›` : "Latest match"}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {pending ? (
        <Text accessibilityLiveRegion="polite" style={styles.pending}>
          {pending}
        </Text>
      ) : null}
      {overview ? (
        <Text style={styles.heroCopy}>
          {fixture
            ? `Match ${fixture.matchNumber} · ${date} · ${timezone}`
            : "Squad edits are closed. No upcoming fixture."}
        </Text>
      ) : (
        <Text style={shared.body}>Loading tournament details…</Text>
      )}
      {overview?.hasEntry ? (
        <>
          <ActionButton
            icon={<Shirt size={19} color={theme.colors.ink} />}
            onPress={() =>
              router.navigate({
                pathname: "/pick-team",
                params: { tournamentId: overview.tournamentId },
              })
            }
          >
            {fixture ? "Pick team" : "View squad"}
          </ActionButton>
          {fixture ? (
            <ActionButton
              variant="secondary"
              icon={<ArrowLeftRight size={19} color={theme.colors.accent} />}
              onPress={() =>
                router.navigate({
                  pathname: "/transfers",
                  params: { tournamentId: overview.tournamentId },
                })
              }
            >
              Transfers
            </ActionButton>
          ) : (
            <ActionButton variant="secondary" onPress={openSchedule}>
              View matches & results
            </ActionButton>
          )}
        </>
      ) : null}
    </View>
  );
}

const pulseFrames = { from: { opacity: 0.52 }, to: { opacity: 0.86 } };
const placeholderExit = FadeOut.duration(150).reduceMotion(ReduceMotion.Never);

function MetricNumber({
  loading,
  large,
  value,
}: {
  loading: boolean;
  large?: boolean;
  value: string;
}) {
  const style = large ? styles.scoreValue : styles.statValue;
  return (
    <View style={styles.numberSlot}>
      <Animated.Text
        style={[
          style,
          {
            opacity: loading ? 0 : 1,
            transitionProperty: "opacity",
            transitionDuration: 200,
            transitionTimingFunction: "ease-out",
          },
        ]}
      >
        {loading ? "…" : value}
      </Animated.Text>
      {loading ? (
        <Animated.View
          accessible={false}
          exiting={placeholderExit}
          style={styles.numberOverlay}
        >
          <Animated.Text
            style={[
              style,
              {
                animationName: pulseFrames,
                animationDuration: 1050,
                animationDirection: "alternate",
                animationTimingFunction: "ease-in-out",
                animationIterationCount: "infinite",
              },
            ]}
          >
            …
          </Animated.Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

function PublishedRules({ rules }: { rules: FantasyOverview["ruleSet"] }) {
  return (
    <View style={styles.stack}>
      <Text style={shared.body}>
        Only starters earn points. Your captain earns{" "}
        {formatMultiplier(rules.captainMultiplier)} points. If your captain
        doesn’t play, your vice-captain gets the multiplier.
      </Text>
      {rules.scoringRules.map((rule) => (
        <Card key={rule.statKey} style={styles.stack}>
          <Text style={shared.cardTitle}>{rule.statName}</Text>
          <Text style={shared.body}>
            {formatPoints(rule.pointsPerUnit, 4)} points per unit
            {rule.minimum === null
              ? ""
              : ` · Minimum stat ${formatPoints(rule.minimum, 4)}`}
            {rule.maximum === null
              ? ""
              : ` · Maximum stat ${formatPoints(rule.maximum, 4)}`}
          </Text>
        </Card>
      ))}
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  heading: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.text,
    marginTop: 10,
    marginBottom: 14,
  },
  content: { width: "100%", maxWidth: 760, alignSelf: "center" },
  rules: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#213F2E",
    marginTop: 12,
  },
  ruleTitle: {
    color: colors.text,
    fontFamily: fonts.label,
    fontSize: 17,
    marginBottom: 3,
  },
  kicker: {
    color: colors.accent,
    fontFamily: fonts.label,
    letterSpacing: 1.4,
    fontSize: 12,
  },
  stack: { gap: 10 },
  numberSlot: { alignItems: "center", alignSelf: "stretch" },
  numberOverlay: { ...StyleSheet.absoluteFill, alignItems: "center" },
  identity: { flexDirection: "row", gap: 12, alignItems: "center" },
  crest: { padding: 10, backgroundColor: colors.deep, borderRadius: 14 },
  score: { flex: 1.3, alignItems: "center", justifyContent: "center" },
  scoreValue: { fontFamily: fonts.display, fontSize: 48, color: colors.accent },
  hero: {
    borderRadius: 18,
    padding: 18,
    backgroundColor: colors.surface,
    gap: 12,
    backgroundImage:
      "linear-gradient(135deg, #234C47 0%, #254735 60%, #173729 100%)",
  },
  title: { fontFamily: fonts.display, fontSize: 29, color: colors.text },
  heroCopy: {
    fontFamily: fonts.label,
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
  },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 2,
  },
  statValue: { fontFamily: fonts.display, fontSize: 30, color: colors.accent },
  pending: { fontFamily: fonts.label, color: colors.warning },
});
