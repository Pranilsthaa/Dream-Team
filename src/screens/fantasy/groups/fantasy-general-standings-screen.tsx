import { useIsFocused, useLocalSearchParams } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";

import { theme } from "@/constants/theme";
import { useFantasyStandings } from "@/features/fantasy/hooks";
import { isFantasyId } from "@/features/fantasy/invite-link";
import { QueryState } from "@/screens/shared/query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";

import { FantasyStandings } from "../fantasy-standings";
import { usePullRefresh } from "../use-pull-refresh";

export function FantasyGeneralStandingsScreen() {
  const { tournamentId } = useLocalSearchParams<{ tournamentId?: string }>();
  const id = isFantasyId(tournamentId) ? tournamentId : undefined;
  const focused = useIsFocused();
  const standings = useFantasyStandings(id, Boolean(id) && focused);
  const pullRefresh = usePullRefresh(() => standings.refetch());

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={[shared.scroll, styles.content]}
      refreshControl={id ? <RefreshControl tintColor={theme.colors.accent} {...pullRefresh} /> : undefined}
    >
      {id ? (
        <FantasyStandings
          pages={standings.data?.pages}
          paused={!standings.data && standings.isPaused}
          loading={standings.isLoading}
          error={standings.error}
          hasMore={standings.hasNextPage}
          loadingMore={standings.isFetchingNextPage}
          onMore={() => void standings.fetchNextPage({ cancelRefetch: false })}
          onRefresh={() => void standings.refetch()}
        />
      ) : <QueryState empty="Choose a tournament to view its standings." />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: "100%", maxWidth: 680, alignSelf: "center" },
});
