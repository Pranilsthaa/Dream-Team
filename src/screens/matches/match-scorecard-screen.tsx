import { useIsFocused, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { theme } from "@/constants/theme";
import {
  matchResultLabel,
  usePublicScorecard,
} from "@/features/leagues/scoring";
import { QueryState } from "@/screens/shared/query-state";
import { ScorecardDetails } from "@/screens/shared/scorecard-details";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const { colors, fonts, space } = theme;

export function MatchScorecardScreen() {
  const { tournamentId, fixtureId } = useLocalSearchParams();
  if (
    typeof tournamentId !== "string" ||
    !uuid.test(tournamentId) ||
    typeof fixtureId !== "string" ||
    !uuid.test(fixtureId)
  ) {
    return <QueryState empty="This match link is invalid." />;
  }

  return (
    <Scorecard
      key={`${tournamentId}/${fixtureId}`}
      tournamentId={tournamentId}
      fixtureId={fixtureId}
    />
  );
}

function Scorecard({
  tournamentId,
  fixtureId,
}: {
  tournamentId: string;
  fixtureId: string;
}) {
  const focused = useIsFocused();
  const query = usePublicScorecard(tournamentId, fixtureId, focused);
  const [refreshing, setRefreshing] = useState(false);
  const card = query.data;
  const status = card?.official
    ? (matchResultLabel(card.official, card) ?? "Official result")
    : card?.status === "live"
      ? "Live"
      : undefined;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.pitch]}
          onRefresh={() => {
            setRefreshing(true);
            void query.refetch().finally(() => setRefreshing(false));
          }}
        />
      }
    >
      {query.error ? (
        <QueryState error={query.error} retry={() => void query.refetch()} />
      ) : null}
      {!card && !query.error ? (
        <QueryState
          loading={query.isLoading}
          empty="Waiting for the scorecard."
        />
      ) : null}
      {card ? (
        <View style={styles.matchHeader}>
          <Text accessibilityRole="header" style={styles.matchTitle}>
            {card.team1.name} vs {card.team2.name}
          </Text>
          {status ? <Text style={styles.matchStatus}>{status}</Text> : null}
        </View>
      ) : null}
      {card?.innings.length ? (
        <ScorecardDetails card={card} />
      ) : card && !card.official ? (
        <QueryState empty="Awaiting first ball." />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, paddingBottom: space.xxl, gap: space.md },
  matchHeader: { gap: space.xs, paddingHorizontal: space.xs },
  matchTitle: { color: colors.text, fontFamily: fonts.label, fontSize: 17 },
  matchStatus: { color: colors.accent, fontFamily: fonts.label, fontSize: 13 },
});
