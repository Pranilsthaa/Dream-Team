import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { formatMoney, formatMultiplier } from "@/features/fantasy/format";
import {
  useCreateFantasyRound,
  useDeleteFantasyRound,
  useDrainFantasyScoringRuns,
  useEditFantasyRound,
  useFantasyScoringRuns,
  useFantasySetup,
  usePublishFantasy,
  useSaveFantasyRules,
  useUpdateFantasyPlayers,
} from "@/features/fantasy/hooks";
import { fantasyKeys } from "@/features/fantasy/keys";
import type { FantasyRuleSet, FantasySetup, ScoringRunStatus } from "@/features/fantasy/types";
import type { Tournament } from "@/features/leagues/api";
import { tournamentPath, useSetupList, type Registration } from "@/features/leagues/match-setup";
import { useAuth } from "@/providers/auth-provider";
import { QueryState } from "@/screens/shared/query-state";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import {
  FantasyFormError,
  FantasyPricingForm,
  FantasyRoundForm,
  FantasyRulesForm,
  fantasyRoleLabel,
} from "./fantasy-forms";
import { MatchCentreTabScroll, useMatchCentre } from "@/screens/management/match-centre-screen";
import { NoticeBanner, PageHeader, StatusPill, formatFixtureDateTime, type StatusTone } from "@/screens/management/match-centre-ui";

type Editor =
  | { kind: "rules" }
  | { kind: "round"; roundId?: string }
  | { kind: "delete-round"; roundId: string }
  | { kind: "pricing"; players: Registration[] }
  | { kind: "publish" };

const runTone: Record<ScoringRunStatus, StatusTone> = {
  pending: "warning",
  running: "live",
  completed: "ok",
  failed: "warning",
  superseded: "default",
};

export function FantasySetupScreen() {
  const { league, tournament, canManage, wide } = useMatchCentre();
  const { session } = useAuth();
  const client = useQueryClient();
  const setup = useFantasySetup(league.id, tournament?.id);
  const canEdit = canManage && tournament?.status !== "completed" && tournament?.status !== "archived";

  function refresh() {
    if (!tournament || !session.user) return;
    const userId = session.user.id;
    const rosterPath = `${tournamentPath(league.id, tournament.id)}/players`;
    void client.invalidateQueries({ queryKey: fantasyKeys.setup(userId, tournament.id, league.id) });
    void client.invalidateQueries({ queryKey: fantasyKeys.scoringRuns(userId, tournament.id, league.id) });
    void client.invalidateQueries({ queryKey: ["match-setup", userId, rosterPath] });
  }

  return (
    <MatchCentreTabScroll
      refreshing={setup.isRefetching}
      onRefresh={tournament ? refresh : undefined}
    >
      {(activeTournament) => (
        <>
          <PageHeader title="Fantasy setup" subtitle={activeTournament.name} wide={wide}
            action={<ActionButton size="compact" variant="secondary" onPress={refresh}>Refresh</ActionButton>} />
          {!setup.data || setup.error ? (
            <QueryState loading={!setup.data && setup.isFetching} error={setup.error}
              empty="Fantasy setup is unavailable." retry={() => void setup.refetch()} />
          ) : null}
          {setup.data ? (
            <SetupContent key={activeTournament.id} tournament={activeTournament} setup={setup.data}
              canEdit={canEdit} canDrain={canManage} />
          ) : null}
        </>
      )}
    </MatchCentreTabScroll>
  );
}

function SetupContent({
  tournament, setup, canEdit, canDrain,
}: {
  tournament: Tournament;
  setup: FantasySetup;
  canEdit: boolean;
  canDrain: boolean;
}) {
  const { showToast } = useMatchCentre();
  const { leagueId, id: tournamentId, timezone } = tournament;
  const [editor, setEditor] = useState<Editor | null>(null);
  const [pageIndex, setPageIndex] = useState(0);

  const roster = useSetupList<Registration>(`${tournamentPath(leagueId, tournamentId)}/players`);
  const saveRules = useSaveFantasyRules(leagueId, tournamentId);
  const createRound = useCreateFantasyRound(leagueId, tournamentId);
  const editRound = useEditFantasyRound(leagueId, tournamentId);
  const deleteRound = useDeleteFantasyRound(leagueId, tournamentId);
  const savePlayers = useUpdateFantasyPlayers(leagueId, tournamentId);
  const publish = usePublishFantasy(leagueId, tournamentId);

  const pages = roster.data?.pages ?? [];
  const currentIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const page = pages[currentIndex];
  const players = page?.data ?? [];
  const selectedRound = editor && "roundId" in editor
    ? setup.rounds.find(({ id }) => id === editor.roundId)
    : undefined;

  function finish(message: string) {
    setEditor(null);
    showToast(message);
  }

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

  const title = editor?.kind === "rules" ? "Scoring and squad rules"
    : editor?.kind === "pricing" ? "Edit player pool"
    : editor?.kind === "delete-round" ? "Delete round"
    : editor?.kind === "publish" ? "Open fantasy entries"
    : editor?.kind === "round" && editor.roundId ? "Edit round"
    : "New round";

  return (
    <View style={styles.stack}>
      <Card style={styles.section}>
        <View style={styles.row}>
          <Text accessibilityRole="header" style={shared.cardTitle}>Fantasy entries</Text>
          <StatusPill label={setup.isOpen ? "Open" : "Draft"} tone={setup.isOpen ? "ok" : "default"} />
        </View>
        {setup.isFrozen ? <Text style={shared.body}>Rules and prices are frozen.</Text> : null}
        {setup.openedAt ? (
          <Text style={shared.body}>Opened {formatFixtureDateTime(setup.openedAt, timezone)}</Text>
        ) : null}
        {!canEdit ? <Text style={shared.body}>Setup is read-only for this tournament or role.</Text> : null}
        {canEdit && !setup.isFrozen ? (
          <ActionButton onPress={() => { publish.reset(); setEditor({ kind: "publish" }); }}>
            Open fantasy entries
          </ActionButton>
        ) : null}
      </Card>

      <Card style={styles.section}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Rules and scoring</Text>
        {setup.ruleSet ? <RulesSummary rule={setup.ruleSet} /> : <Text style={shared.body}>No rules configured.</Text>}
        {canEdit && !setup.isFrozen ? (
          <ActionButton variant="secondary" onPress={() => setEditor({ kind: "rules" })}>
            {setup.ruleSet ? "Edit rules" : "Configure rules"}
          </ActionButton>
        ) : null}
      </Card>

      <Card style={styles.section}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Rounds</Text>
        {setup.rounds.length ? (
          <Text style={shared.body}>Assign fixtures to rounds from Schedule.</Text>
        ) : <Text style={shared.body}>No rounds yet.</Text>}
        {setup.rounds.map((round) => (
          <View key={round.id} style={styles.item}>
            <View style={styles.row}>
              <Text style={[shared.body, styles.grow]}>{round.number}. {round.name}</Text>
              <StatusPill label={round.isLocked ? "Locked" : "Unlocked"} tone={round.isLocked ? "warning" : "ok"} />
            </View>
            <Text style={shared.body}>
              {formatFixtureDateTime(round.deadline, timezone)} · {round.fixtureCount} {round.fixtureCount === 1 ? "fixture" : "fixtures"}
            </Text>
            {canEdit && !round.isLocked ? (
              <View style={styles.actions}>
                <ActionButton size="compact" variant="secondary" onPress={() => setEditor({ kind: "round", roundId: round.id })}>
                  Edit round
                </ActionButton>
                {round.fixtureCount === 0 ? (
                  <ActionButton size="compact" variant="secondary" onPress={() => {
                    deleteRound.reset();
                    setEditor({ kind: "delete-round", roundId: round.id });
                  }}>
                    Delete round
                  </ActionButton>
                ) : null}
              </View>
            ) : null}
          </View>
        ))}
        {canEdit ? (
          <ActionButton variant="secondary" onPress={() => setEditor({ kind: "round" })}>New round</ActionButton>
        ) : null}
      </Card>

      <Card style={styles.section}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Player pool</Text>
        <Text style={shared.body}>
          {setup.poolSummary.activeRegistrations} eligible of {setup.poolSummary.totalRegistrations} registered · {setup.poolSummary.pricedActiveRegistrations} eligible with prices
        </Text>
        {roster.error || !players.length ? (
          <QueryState loading={!page && roster.isFetching} error={roster.error}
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
          <ActionButton variant="secondary" onPress={() => setEditor({ kind: "pricing", players })}>Edit this page</ActionButton>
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

      <ScoringQueue tournament={tournament} canDrain={canDrain} />

      <BottomSheet open={editor !== null && canEdit} onClose={() => setEditor(null)} title={title}>
        {editor?.kind === "rules" && !setup.isFrozen ? (
          <FantasyRulesForm setup={setup} onSave={saveRules.mutateAsync} onSaved={() => finish("Fantasy rules saved")} />
        ) : null}
        {editor?.kind === "round" && (!editor.roundId || (selectedRound && !selectedRound.isLocked)) ? (
          <FantasyRoundForm round={selectedRound} timezone={timezone}
            suggestedNumber={1 + Math.max(0, ...setup.rounds.map(({ number }) => number))}
            onSave={({ number, name, deadline }) => selectedRound
              ? editRound.mutateAsync({
                roundId: selectedRound.id,
                input: deadline === selectedRound.deadline ? { name } : { name, deadline },
              })
              : createRound.mutateAsync({ number, name, deadline })}
            onSaved={() => finish(selectedRound ? "Round saved" : "Round created")}
          />
        ) : null}
        {editor?.kind === "delete-round" && selectedRound && !selectedRound.isLocked && !selectedRound.fixtureCount ? (
          <View style={styles.section}>
            <Text style={shared.body}>Delete {selectedRound.name} from this tournament?</Text>
            <FantasyFormError message={deleteRound.error?.message} />
            <ActionButton variant="danger" loading={deleteRound.isPending}
              onPress={() => deleteRound.mutate(selectedRound.id, { onSuccess: () => finish("Round deleted") })}>
              Delete round
            </ActionButton>
          </View>
        ) : null}
        {editor?.kind === "pricing" ? (
          <FantasyPricingForm players={editor.players} frozen={setup.isFrozen}
            onSave={savePlayers.mutateAsync} onSaved={() => finish("Player pool saved")} />
        ) : null}
        {editor?.kind === "publish" ? (
          <View style={styles.section}>
            <Text style={shared.body}>Opening entries freezes the rules and player prices for this tournament.</Text>
            <FantasyFormError message={publish.error?.message} />
            <ActionButton loading={publish.isPending} disabled={setup.isFrozen}
              onPress={() => publish.mutate(undefined, { onSuccess: () => finish("Fantasy entries opened") })}>
              Confirm and open entries
            </ActionButton>
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

function RulesSummary({ rule }: { rule: FantasyRuleSet }) {
  return (
    <View style={styles.item}>
      <Text style={shared.body}>{rule.name} · Version {rule.version}</Text>
      <Text style={shared.body}>{rule.squadSize} squad slots · {rule.startingSize} starters · {rule.transferLimit} transfers</Text>
      <Text style={shared.body}>
        {rule.budget === null ? "No budget" : `Budget ${formatMoney(rule.budget)}`} · {rule.maxPerTeam ?? "No"} team cap · {formatMultiplier(rule.captainMultiplier)} captain
      </Text>
      {Object.entries(rule.roleLimits).map(([role, { min, max }]) => (
        <Text key={role} style={shared.body}>{fantasyRoleLabel(role)} · {min}–{max} per squad</Text>
      ))}
      {rule.scoringRules.map((weight) => (
        <Text key={weight.statKey} style={shared.body}>
          {weight.statName} · {weight.pointsPerUnit} pts per unit
          {weight.minimum === null ? "" : ` · min ${weight.minimum}`}
          {weight.maximum === null ? "" : ` · max ${weight.maximum}`}
        </Text>
      ))}
    </View>
  );
}

function ScoringQueue({ tournament, canDrain }: { tournament: Tournament; canDrain: boolean }) {
  const { leagueId, id, timezone } = tournament;
  const runs = useFantasyScoringRuns(leagueId, id);
  const drain = useDrainFantasyScoringRuns(leagueId, id);
  const [limit, setLimit] = useState(8);
  const data = runs.data?.data ?? [];
  return (
    <Card style={styles.section}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={shared.cardTitle}>Scoring queue</Text>
        <ActionButton size="compact" variant="secondary" loading={runs.isRefetching}
          onPress={() => void runs.refetch()}>Refresh queue</ActionButton>
      </View>
      {canDrain ? (
        <ActionButton variant="secondary" loading={drain.isPending} onPress={() => drain.mutate()}>
          Process scoring queue
        </ActionButton>
      ) : null}
      <FantasyFormError message={drain.error?.message} />
      {drain.data ? (
        <Text accessibilityLiveRegion="polite" style={shared.body}>
          {drain.data.processed} processed · {drain.data.completed} completed · {drain.data.failed} failed · {drain.data.superseded} superseded
        </Text>
      ) : null}
      {runs.error || !data.length ? (
        <QueryState loading={runs.isLoading} error={runs.error} empty="No scoring runs yet."
          retry={() => void runs.refetch()} />
      ) : null}
      {data.slice(0, limit).map((run) => (
        <View key={run.id} style={styles.item}>
          <View style={styles.row}>
            <Text style={[shared.body, styles.grow]}>Match {run.matchNumber ?? run.matchId}</Text>
            <StatusPill label={run.status} tone={runTone[run.status]} />
          </View>
          <Text style={shared.body}>
            {formatFixtureDateTime(run.createdAt, timezone)} · {run.attempts} {run.attempts === 1 ? "attempt" : "attempts"}
          </Text>
          {run.lastError ? <Text style={shared.body}>{run.lastError}</Text> : null}
        </View>
      ))}
      {data.length > limit ? (
        <ActionButton size="compact" variant="secondary" onPress={() => setLimit(limit + 8)}>More scoring runs</ActionButton>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  section: { gap: 12 },
  item: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  grow: { flex: 1 },
});
