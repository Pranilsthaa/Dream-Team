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
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { FantasyLeaguesSection } from "@/screens/fantasy/groups/fantasy-leagues-section";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import {
  Card,
  SectionHeading,
  dashboardStyles as shared,
} from "@/screens/shared/ui";
import { ArrowLeftRight, Shield, Shirt } from "lucide-react-native";

export function HomeScreen() {
  const { tournament, query } = useSpectatorTournament();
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
        <ScrollView contentContainerStyle={[shared.scroll, styles.content]}>
          <SectionHeading>Fantasy</SectionHeading>
          {query.isLoading ? (
            <TournamentSummary />
          ) : (
            <FantasyQueryState
              label="Loading fantasy dashboard"
              paused={!query.data && query.isPaused}
              error={query.error}
              empty={
                query.data
                  ? "No published tournaments yet."
                  : "Waiting for a connection."
              }
              retry={() => query.refetch()}
            />
          )}
        </ScrollView>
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
        <SectionHeading>Fantasy</SectionHeading>
        {unavailable ? (
          <Card style={styles.stack}>
            <Text style={shared.cardTitle}>Fantasy entries aren’t open</Text>
            <Text style={shared.body}>
              You can still follow this tournament in Matches.
            </Text>
            <ActionButton
              variant="secondary"
              onPress={() => router.navigate("/matches")}
            >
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
                <SectionHeading
                  action="How points work"
                  onPress={() => setShowRules(true)}
                >
                  Scoring rules
                </SectionHeading>
                <Card style={styles.stack}>
                  <Text style={shared.cardTitle}>{overview.ruleSet.name}</Text>
                  <Text style={shared.body}>
                    {overview.ruleSet.scoringRules.length} scoring metrics ·{" "}
                    {formatMultiplier(overview.ruleSet.captainMultiplier)}{" "}
                    captain multiplier
                  </Text>
                </Card>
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
            ? `Next editable match · Match ${fixture.matchNumber} · Scheduled ${date} · ${timezone}`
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
            Pick Team
          </ActionButton>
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
        </>
      ) : overview && fixture ? (
        <ActionButton
          onPress={() =>
            router.navigate({
              pathname: "/squad",
              params: { tournamentId: overview.tournamentId },
            })
          }
        >
          Build squad
        </ActionButton>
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
        The captain earns {formatMultiplier(rules.captainMultiplier)} points.
        The vice-captain takes over when the captain doesn’t play.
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
  content: { width: "100%", maxWidth: 760, alignSelf: "center" },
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
    fontSize: 14,
    lineHeight: 20,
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
