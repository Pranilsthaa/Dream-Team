import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { formatMoney } from "@/features/fantasy/format";
import { useFantasySetup, useUpdateFantasyPlayers } from "@/features/fantasy/hooks";
import type { FantasySetup } from "@/features/fantasy/types";
import type { Tournament } from "@/features/leagues/api";
import { tournamentPath, useSetupList, type Registration } from "@/features/leagues/match-setup";
import { MatchCentreTabScroll, useMatchCentre } from "@/screens/management/match-centre-screen";
import { NoticeBanner, StatusPill } from "@/screens/management/match-centre-ui";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import { FantasyPricingForm, fantasyRoleLabel } from "./fantasy-forms";

export function FantasyPlayerPoolScreen() {
  const { league, tournament, canManage } = useMatchCentre();
  if (!tournament) return <MatchCentreTabScroll>{() => null}</MatchCentreTabScroll>;
  return <TournamentPlayerPool key={tournament.id} leagueId={league.id} tournament={tournament} canManage={canManage} />;
}

function TournamentPlayerPool({ leagueId, tournament, canManage }: {
  leagueId: string;
  tournament: Tournament;
  canManage: boolean;
}) {
  const setup = useFantasySetup(leagueId, tournament.id);
  const roster = useSetupList<Registration>(`${tournamentPath(leagueId, tournament.id)}/players`, Boolean(setup.data));
  const canEdit = canManage && tournament.status !== "completed" && tournament.status !== "archived";

  const pullRefresh = usePullRefresh(() => Promise.all([
    setup.refetch(), setup.data && roster.refetch(),
  ]));

  return (
    <MatchCentreTabScroll {...pullRefresh}>
      {() => (
        <>
          {!setup.data || setup.error ? (
            <FantasyQueryState label="Loading fantasy setup" paused={!setup.data && setup.isPaused} loading={setup.isLoading} error={setup.error}
              empty="Fantasy setup is unavailable." retry={() => void setup.refetch()} />
          ) : null}
          {setup.data ? <PlayerPool tournament={tournament} setup={setup.data} roster={roster} canEdit={canEdit} /> : null}
        </>
      )}
    </MatchCentreTabScroll>
  );
}

function PlayerPool({ tournament, setup, roster, canEdit }: {
  tournament: Tournament;
  setup: FantasySetup;
  roster: ReturnType<typeof useSetupList<Registration>>;
  canEdit: boolean;
}) {
  const { showToast } = useMatchCentre();
  const [pageIndex, setPageIndex] = useState(0);
  const [editingPlayers, setEditingPlayers] = useState<Registration[]>();
  const savePlayers = useUpdateFantasyPlayers(tournament.leagueId, tournament.id);
  const pages = roster.data?.pages.filter((page) => page.data.length > 0) ?? [];
  const currentIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const page = pages[currentIndex];
  const players = page?.data ?? [];

  async function nextRosterPage() {
    if (currentIndex + 1 < pages.length) {
      setPageIndex(currentIndex + 1);
      return;
    }
    const result = await roster.fetchNextPage({ cancelRefetch: false });
    if (result.data?.pages[currentIndex + 1]?.data.length) {
      setPageIndex(currentIndex + 1);
    }
  }

  return (
    <>
      <Card style={styles.section}>
        <Text accessibilityRole="header" style={shared.cardTitle}>{tournament.name}</Text>
        {setup.isFrozen ? <Text style={shared.body}>Player prices are frozen.</Text> : null}
        {!canEdit ? <Text style={shared.body}>Player pool is read-only for this tournament or role.</Text> : null}
        <Text style={shared.body}>
          {setup.poolSummary.activeRegistrations} eligible of {setup.poolSummary.totalRegistrations} registered · {setup.poolSummary.pricedActiveRegistrations} eligible with prices
        </Text>
        {roster.error || !players.length ? (
          <FantasyQueryState label="Loading registered players" paused={!roster.data && roster.isPaused} loading={roster.isLoading} error={roster.error}
            empty="No players registered for this tournament." retry={() => void roster.refetch()} />
        ) : null}
        {players.some(({ price }) => price === undefined) ? (
          <NoticeBanner>The API needs the updated staff roster response to show and edit prices.</NoticeBanner>
        ) : null}
        {players.map((player) => (
          <View key={player.id} style={styles.row}>
            <View style={styles.grow}>
              <Text style={shared.cardTitle}>{player.name}</Text>
              <Text style={shared.body}>{fantasyRoleLabel(player.role)} · {formatMoney(player.price)}</Text>
            </View>
            <StatusPill label={player.isActive ? "Eligible" : "Ineligible"} tone={player.isActive ? "ok" : "default"} />
          </View>
        ))}
        {canEdit && players.length ? (
          <ActionButton variant="secondary" onPress={() => setEditingPlayers(players)}>Edit this page</ActionButton>
        ) : null}
        {pages.length > 1 || roster.hasNextPage ? (
          <View style={styles.row}>
            <ActionButton size="compact" variant="secondary" disabled={currentIndex === 0}
              onPress={() => setPageIndex(currentIndex - 1)}>Previous</ActionButton>
            <Text style={shared.body}>Page {currentIndex + 1}</Text>
            <ActionButton size="compact" variant="secondary"
              disabled={!roster.hasNextPage && currentIndex + 1 >= pages.length}
              loading={roster.isFetchingNextPage} onPress={() => void nextRosterPage()}>Next</ActionButton>
          </View>
        ) : null}
      </Card>

      <BottomSheet open={canEdit && Boolean(editingPlayers)} onClose={() => setEditingPlayers(undefined)} title="Edit player pool">
        {canEdit && editingPlayers ? (
          <FantasyPricingForm players={editingPlayers} frozen={setup.isFrozen}
            onSave={savePlayers.mutateAsync} onSaved={() => {
              setEditingPlayers(undefined);
              showToast("Player pool saved");
            }} />
        ) : null}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  grow: { flex: 1 },
});
