import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { formatMultiplier, formatPoints } from "@/features/fantasy/format";
import type { FantasyEntryPoints, FantasyMatchPoints, FantasyPickPoints, FantasyScoringRule } from "@/features/fantasy/types";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";

type Props = {
  points?: FantasyEntryPoints;
  rules: FantasyScoringRule[];
  loading: boolean;
  paused: boolean;
  error: Error | null;
  onRefresh: () => void;
  onMatch: (matchId: string) => void;
};

export function FantasyPointsBreakdown({ points, rules, loading, paused, error, onRefresh, onMatch }: Props) {
  const [openMatchId, setOpenMatchId] = useState<string>();
  const labels = new Map(rules.map((rule) => [rule.statKey, rule.statName]));
  return (
    <View style={styles.list}>
      {points ? <Text style={shared.cardTitle}>{formatPoints(points.totalPoints, 4)} total points</Text> : null}
      {points?.pointsPending ? <Text style={styles.pending}>Scoring is in progress.</Text> : null}
      {error || !points?.matches.length ? (
        <FantasyQueryState label="Loading points breakdown" loading={loading} paused={paused} error={error}
          empty={points?.pointsPending ? "Match breakdowns will appear after scoring." : "No match points to show yet."}
          retry={onRefresh}
        />
      ) : null}
      {points?.matches.map((match) => {
        const expanded = openMatchId === match.matchId;
        return (
          <Card key={match.matchId} style={styles.list}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              accessibilityLabel={`Match ${match.matchNumber}, ${formatPoints(match.points, 4)} points`}
              onPress={() => setOpenMatchId(expanded ? undefined : match.matchId)}
              style={styles.matchHeader}>
              <View style={styles.grow}>
                <Text style={shared.cardTitle}>Match {match.matchNumber}</Text>
                {match.recalculationPending ? <Text style={styles.pending}>Recalculation pending</Text> : null}
              </View>
              <Text style={styles.total}>{formatPoints(match.points, 4)} pts</Text>
              {expanded ? <ChevronUp size={18} color={theme.colors.accent} /> : <ChevronDown size={18} color={theme.colors.accent} />}
            </Pressable>
            {expanded ? <>
              <MatchPicks match={match} labels={labels} />
              <ActionButton variant="secondary" onPress={() => onMatch(match.matchId)}>View match lineup</ActionButton>
            </> : null}
          </Card>
        );
      })}
    </View>
  );
}

function MatchPicks({ match, labels }: { match: FantasyMatchPoints; labels: Map<string, string> }) {
  const captainPlayed = match.picks.some((pick) => pick.isStarting && pick.isCaptain && pick.participated);
  if (!match.picks.length) return <Text style={shared.body}>You had no saved lineup for this match.</Text>;
  return match.picks.map((pick) => (
    <PickBreakdown key={pick.tournamentPlayerId} pick={pick} labels={labels}
      viceFallback={pick.isStarting && pick.isViceCaptain && pick.participated && !captainPlayed}
    />
  ));
}

function PickBreakdown({
  pick, labels, viceFallback,
}: {
  pick: FantasyPickPoints;
  labels: Map<string, string>;
  viceFallback: boolean;
}) {
  const role = pick.isCaptain ? "Captain" : pick.isViceCaptain ? "Vice-captain" : pick.isStarting ? "Starter" : "Bench";
  return (
    <View style={styles.pick}>
      <Text style={shared.cardTitle}>{pick.playerName}</Text>
      <Text style={shared.body}>{role} · {pick.participated ? "Played" : "Didn’t play"}</Text>
      {viceFallback ? <Text style={styles.pending}>Vice-captain took over the captain multiplier.</Text> : null}
      <View style={styles.line}>
        <Text style={shared.body}>Base {formatPoints(pick.basePoints, 4)} · {formatMultiplier(pick.appliedMultiplier)} multiplier</Text>
        <Text style={styles.total}>{formatPoints(pick.effectivePoints, 4)} pts scored</Text>
      </View>
      {Object.entries(pick.breakdown).map(([stat, contribution]) => (
        <View key={stat} style={styles.line}>
          <Text style={[shared.body, styles.grow]}>{labels.get(stat) ?? stat.replaceAll("_", " ")}</Text>
          <Text style={shared.body}>{formatPoints(contribution, 4)} pts</Text>
        </View>
      ))}
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  list: { gap: 10 },
  grow: { flex: 1 },
  matchHeader: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  pick: { gap: 5, borderTopWidth: 1, borderColor: colors.secondaryBorder, paddingTop: 10 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 },
  pending: { color: colors.warning, fontFamily: fonts.label, fontSize: 13 },
  total: { color: colors.accent, fontFamily: fonts.display, fontSize: 18 },
});
