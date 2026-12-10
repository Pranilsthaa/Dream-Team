import { Redirect, useIsFocused, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";
import { useFantasyEntry, useFantasyOverview } from "@/features/fantasy/hooks";
import { isFantasyId } from "@/features/fantasy/invite-link";
import type { FantasyOverview } from "@/features/fantasy/types";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { QueryState } from "@/screens/shared/query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";

import { LineupPlaceholder } from "../cricket-ground";
import { useEditableFixture } from "../editable-fixture";
import { FixtureGround } from "./fixture-ground";

export function PickTeamScreen() {
  const { tournamentId: target, matchId } = useLocalSearchParams<{ tournamentId?: string; matchId?: string }>();
  const tournamentId = isFantasyId(target) ? target : undefined;
  const focused = useIsFocused();
  const overview = useFantasyOverview(tournamentId, focused);

  if (tournamentId && isFantasyId(matchId)) {
    return <Redirect href={{ pathname: "/match-points", params: { tournamentId, matchId } }} />;
  }

  return (
    <ScrollView style={shared.screen} contentContainerStyle={shared.scroll}>
      {overview.data?.isOpen ? (
        <>
          {overview.error ? <QueryState error={overview.error} retry={() => void overview.refetch()} /> : null}
          <EditableLineup overview={overview.data} focused={focused} stale={Boolean(overview.error)} />
        </>
      ) : overview.isLoading ? (
        <LineupPlaceholder loadingHeader />
      ) : (
        <FantasyQueryState
          label="Loading team"
          paused={Boolean(tournamentId) && overview.isPaused}
          error={overview.error}
          empty="No tournament lineup is available."
          retry={() => void overview.refetch()}
        />
      )}
    </ScrollView>
  );
}

function EditableLineup({ overview, focused, stale }: { overview: FantasyOverview; focused: boolean; stale: boolean }) {
  const { editableFixture, tournamentId } = overview;
  const matchId = editableFixture?.id;
  const fixture = useEditableFixture(tournamentId, matchId, focused);
  const entry = useFantasyEntry(tournamentId, matchId, focused && overview.hasEntry);
  const scheduled = editableFixture
    ? new Date(editableFixture.date).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: overview.timezone ?? "UTC",
      })
    : undefined;
  const canEdit = Boolean(
    matchId &&
    !stale &&
    !entry.data?.isLocked &&
    (!fixture || fixture.status === "upcoming"),
  );
  const captain = entry.data?.picks.find((pick) => pick.isCaptain);
  const viceCaptain = entry.data?.picks.find((pick) => pick.isViceCaptain);
  if (!entry.data && entry.isLoading) {
    return <LineupPlaceholder loadingHeader startingSize={overview.ruleSet.startingSize} squadSize={overview.ruleSet.squadSize} />;
  }

  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.match}>
          {editableFixture ? `Match ${editableFixture.matchNumber}` : "Tournament squad"}
        </Text>
        {fixture ? <Text style={styles.teams}>{fixture.team1.code} v {fixture.team2.code}</Text> : null}
        {scheduled && canEdit ? <Text style={shared.body}>Scheduled {scheduled}</Text> : null}
        {!canEdit ? <Text style={shared.body}>{stale ? "Refresh to check whether lineup edits are open." : "Lineup edits are closed."}</Text> : null}
      </View>
      {entry.data ? (
        <>
          <View style={styles.leadership}>
            <Leadership label="Captain" name={captain?.playerName} />
            <Leadership label="Vice-captain" name={viceCaptain?.playerName} />
          </View>
          {canEdit ? <Text style={styles.hint}>Tap a player to change captaincy or substitute.</Text> : null}
        </>
      ) : null}
      <FixtureGround
        key={matchId ?? "current"}
        overview={overview}
        matchId={matchId}
        entry={entry}
        canEdit={canEdit}
        fixture={fixture}
      />
    </View>
  );
}

function Leadership({ label, name }: { label: string; name?: string }) {
  return (
    <View style={styles.leader}>
      <Text style={shared.body}>{label}</Text>
      <Text style={styles.leaderName}>{name ?? "Unassigned"}</Text>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  stack: { gap: 8 },
  header: { alignItems: "center", paddingVertical: 8, gap: 2 },
  match: { color: colors.text, fontFamily: fonts.display, fontSize: 32 },
  teams: { color: colors.accent, fontFamily: fonts.label, fontSize: 15 },
  leadership: { flexDirection: "row", gap: 8 },
  leader: { flex: 1, backgroundColor: colors.deep, borderRadius: 12, padding: 10, gap: 2 },
  leaderName: { color: colors.accent, fontFamily: fonts.label, fontSize: 16 },
  hint: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
});
