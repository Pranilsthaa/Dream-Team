import { useIsFocused, useLocalSearchParams } from "expo-router";
import { ScrollView } from "react-native";

import { useFantasyOverview, useFantasyPoints } from "@/features/fantasy/hooks";
import { isFantasyId } from "@/features/fantasy/invite-link";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { QueryState } from "@/screens/shared/query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";
import { LineupPlaceholder } from "../cricket-ground";
import { MatchLineup } from "./match-lineup";

export function PickTeamScreen() {
  const params = useLocalSearchParams<{
    tournamentId?: string;
    matchId?: string;
  }>();
  const tournamentId = isFantasyId(params.tournamentId)
    ? params.tournamentId
    : undefined;
  const matchId = isFantasyId(params.matchId) ? params.matchId : undefined;
  const focused = useIsFocused();
  const overview = useFantasyOverview(tournamentId, focused);
  const points = useFantasyPoints(
    tournamentId,
    focused && Boolean(overview.data?.hasEntry),
  );
  return (
    <ScrollView style={shared.screen} contentContainerStyle={[shared.scroll, { paddingBottom: 12 }]}>
      {overview.data?.isOpen ? (
        <>
          {points.error ? (
            <QueryState
              error={points.error}
              retry={() => void points.refetch()}
            />
          ) : null}
          <MatchLineup
            key={`${tournamentId}:${matchId ?? ""}`}
            overview={overview.data}
            focused={focused}
            loadingPoints={points.isLoading}
            matches={points.data?.matches ?? []}
            initialMatch={matchId}
          />
        </>
      ) : tournamentId && overview.isLoading ? (
        <LineupPlaceholder loadingHeader />
      ) : (
        <FantasyQueryState
          label="Loading lineup"
          paused={!overview.data && overview.isPaused}
          loading={Boolean(tournamentId) && overview.isLoading}
          error={overview.error}
          empty="No tournament lineup is available."
          retry={() => void overview.refetch()}
        />
      )}
    </ScrollView>
  );
}
