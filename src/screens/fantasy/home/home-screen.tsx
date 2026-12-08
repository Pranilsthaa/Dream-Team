import { router, useIsFocused } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { formatMultiplier, formatPoints, isNotFound } from "@/features/fantasy/format";
import { useFantasyOverview, useFantasyPoints, useFantasyStandings } from "@/features/fantasy/hooks";
import type { FantasyOverview } from "@/features/fantasy/types";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { FantasyPointsBreakdown } from "./fantasy-points-breakdown";
import { FantasyStandings } from "@/screens/fantasy/fantasy-standings";
import { DashboardIcon, type IconName } from "@/screens/shared/icon";
import { QueryState } from "@/screens/shared/query-state";
import { Card, SectionHeading, dashboardStyles as shared } from "@/screens/shared/ui";

const actions: { label: string; icon: IconName }[] = [
  { label: "Create league", icon: "plus" },
  { label: "Join with code", icon: "link" },
  { label: "Add players", icon: "players" },
];

type Sheet = "points" | "rules";

export function HomeScreen() {
  const { tournament, query } = useSpectatorTournament();
  return (
    <View style={shared.screen}>
      {tournament ? (
        <TournamentFantasy key={tournament.id} tournamentId={tournament.id} timezone={tournament.timezone} />
      ) : (
        <ScrollView contentContainerStyle={shared.scroll}>
          <FantasyHeading />
          <QueryState loading={query.isLoading} error={query.error}
            empty={query.data ? "No published tournaments yet." : "Waiting for a connection."}
            retry={() => void query.refetch()} />
        </ScrollView>
      )}
    </View>
  );
}

function FantasyHeading() {
  return (
    <SectionHeading action="My leagues" onPress={() => router.navigate("/leagues")}>
      Fantasy
    </SectionHeading>
  );
}

function TournamentFantasy({ tournamentId, timezone }: { tournamentId: string; timezone: string }) {
  const focused = useIsFocused();
  const overviewQuery = useFantasyOverview(tournamentId, focused);
  const unavailable = isNotFound(overviewQuery.error) || overviewQuery.data?.isOpen === false;
  const overview = unavailable ? undefined : overviewQuery.data;
  const standings = useFantasyStandings(tournamentId, focused && Boolean(overview));
  const points = useFantasyPoints(tournamentId, focused && Boolean(overview?.hasEntry));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const myStanding = standings.data?.pages[0]?.myStanding;
  const pointsPending = standings.data?.pages[0]?.pointsPending || points.data?.pointsPending;
  const recalculationPending = points.data?.matches.some((match) => match.recalculationPending);

  function refresh() {
    void overviewQuery.refetch();
    if (overview) void standings.refetch();
    if (overview?.hasEntry) void points.refetch();
  }

  return (
    <View style={shared.screen}>
      <ScrollView contentContainerStyle={shared.scroll}
        refreshControl={<RefreshControl onRefresh={refresh} tintColor={theme.colors.accent}
          refreshing={overviewQuery.isRefetching || standings.isRefetching || points.isRefetching} />}>
        <FantasyHeading />
        {unavailable ? (
          <Card style={styles.stack}>
            <Text style={shared.cardTitle}>Fantasy entries aren’t open</Text>
            <Text style={shared.body}>You can still follow this tournament in Matches.</Text>
            <ActionButton variant="secondary" onPress={() => router.navigate("/matches")}>View matches</ActionButton>
          </Card>
        ) : (
          <>
            {!overview || overviewQuery.error ? (
              <QueryState loading={!overview && overviewQuery.isLoading} error={overviewQuery.error}
                empty="Fantasy is unavailable." retry={() => void overviewQuery.refetch()} />
            ) : null}
            {overview ? (
              <>
                <FantasyHero overview={overview} timezone={timezone} rank={myStanding?.rank}
                  points={points.data?.totalPoints ?? myStanding?.totalPoints}
                  pending={recalculationPending ? "Recalculation pending" : pointsPending ? "Scoring pending" : undefined}
                  onPoints={() => setSheet("points")}
                />
                <SectionHeading action="How points work" onPress={() => setSheet("rules")}>Scoring rules</SectionHeading>
                <Card style={styles.stack}>
                  <Text style={shared.cardTitle}>{overview.ruleSet.name}</Text>
                  <Text style={shared.body}>
                    {overview.ruleSet.scoringRules.length} scoring metrics · {formatMultiplier(overview.ruleSet.captainMultiplier)} captain multiplier
                  </Text>
                </Card>
                <SectionHeading>Tournament standings</SectionHeading>
                <FantasyStandings pages={standings.data?.pages} loading={standings.isLoading}
                  error={standings.error} hasMore={standings.hasNextPage} loadingMore={standings.isFetchingNextPage}
                  onMore={() => void standings.fetchNextPage({ cancelRefetch: false })}
                  onRefresh={() => void standings.refetch()}
                />
                <SectionHeading action="All matches" onPress={() => router.navigate("/matches")}>Quick actions</SectionHeading>
                <View style={styles.actions}>
                  {actions.map(({ label, icon }) => (
                    <Pressable key={label} accessibilityRole="button" style={styles.action}
                      onPress={() => {
                        if (icon === "link") router.navigate("/fantasy-invite");
                        else if (icon === "plus") router.navigate({ pathname: "/leagues", params: { create: "group" } });
                        else router.navigate("/squad");
                      }}>
                      <DashboardIcon name={icon} size={24} />
                      <Text style={styles.actionLabel}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
      <BottomSheet open={Boolean(overview && sheet)} onClose={() => setSheet(null)}
        title={sheet === "points" ? "Points breakdown" : "How points work"}>
        {sheet === "points" && overview?.hasEntry ? (
          <FantasyPointsBreakdown points={points.data} rules={overview.ruleSet.scoringRules}
            loading={points.isLoading} error={points.error} onRefresh={() => void points.refetch()} />
        ) : null}
        {sheet === "rules" && overview ? <PublishedRules rules={overview.ruleSet} /> : null}
      </BottomSheet>
    </View>
  );
}

function FantasyHero({
  overview, timezone, rank, points, pending, onPoints,
}: {
  overview: FantasyOverview;
  timezone: string;
  rank?: number;
  points?: string;
  pending?: string;
  onPoints: () => void;
}) {
  const round = overview.editableRound;
  const date = round ? new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium", timeStyle: "short", timeZone: timezone,
  }).format(new Date(round.deadline)) : null;
  return (
    <View style={styles.hero}>
      <View pointerEvents="none" style={styles.stripes}>
        {Array.from({ length: 12 }, (_, index) => (
          <View key={index} style={[styles.stripe, index % 2 === 0 && styles.stripeAlt]} />
        ))}
      </View>
      <Text accessibilityRole="header" style={styles.title}>{overview.tournamentName}</Text>
      {overview.entryName ? <Text style={styles.heroCopy}>{overview.entryName}</Text> : null}
      <View style={styles.stats}>
        <SummaryStat label="Tournament rank" value={rank === undefined ? "—" : `#${rank}`} />
        <SummaryStat label="Total points" value={formatPoints(points, 4)} />
      </View>
      {pending ? <Text accessibilityLiveRegion="polite" style={styles.pending}>{pending}</Text> : null}
      <Text style={styles.heroCopy}>
        {round ? `${round.name} · Locks ${date} · ${timezone}` : "No upcoming squad deadline."}
      </Text>
      {overview.hasEntry || round ? (
        <ActionButton onPress={() => router.navigate("/squad")}>
          {overview.hasEntry ? "My squad" : "Build squad"}
        </ActionButton>
      ) : null}
      {overview.hasEntry ? (
        <ActionButton variant="secondary" onPress={onPoints}>Points breakdown</ActionButton>
      ) : null}
    </View>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={shared.body}>{label}</Text>
    </View>
  );
}

function PublishedRules({ rules }: { rules: FantasyOverview["ruleSet"] }) {
  return (
    <View style={styles.stack}>
      <Text style={shared.body}>The captain earns {formatMultiplier(rules.captainMultiplier)} points. The vice-captain takes over when the captain doesn’t play.</Text>
      {rules.scoringRules.map((rule) => (
        <Card key={rule.statKey} style={styles.stack}>
          <Text style={shared.cardTitle}>{rule.statName}</Text>
          <Text style={shared.body}>
            {formatPoints(rule.pointsPerUnit, 4)} points per unit
            {rule.minimum === null ? "" : ` · Minimum stat ${formatPoints(rule.minimum, 4)}`}
            {rule.maximum === null ? "" : ` · Maximum stat ${formatPoints(rule.maximum, 4)}`}
          </Text>
        </Card>
      ))}
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  stack: { gap: 10 },
  hero: {
    borderRadius: 20, borderWidth: 2, borderBottomWidth: 6, borderColor: colors.border,
    overflow: "hidden", padding: 16, backgroundColor: colors.pitch, gap: 12,
  },
  stripes: { ...StyleSheet.absoluteFill, flexDirection: "row" },
  stripe: { flex: 1, backgroundColor: colors.pitch },
  stripeAlt: { backgroundColor: colors.pitchAlternate },
  title: { fontFamily: fonts.display, fontSize: 29, color: colors.text },
  heroCopy: { fontFamily: fonts.label, fontSize: 14, lineHeight: 20, color: colors.text },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1, backgroundColor: colors.deep, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 8,
    alignItems: "center", gap: 2,
  },
  statValue: { fontFamily: fonts.display, fontSize: 30, color: colors.accent },
  pending: { fontFamily: fonts.label, color: colors.warning },
  actions: { flexDirection: "row", gap: 8 },
  action: {
    flex: 1, alignItems: "center", justifyContent: "center", padding: 8, gap: 8, backgroundColor: colors.surface,
    borderColor: colors.border, borderWidth: 2, borderBottomWidth: 5, borderRadius: 14, minHeight: 82,
  },
  actionLabel: { fontFamily: fonts.label, fontSize: 13, lineHeight: 17, textAlign: "center", color: colors.text },
});
