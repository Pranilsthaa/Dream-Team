import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { formatMoney, formatMultiplier } from "@/features/fantasy/format";
import {
  useDrainFantasyScoringRuns,
  useFantasyScoringRuns,
  useFantasySetup,
  usePublishFantasy,
  useSaveFantasyRules,
} from "@/features/fantasy/hooks";
import { fantasyKeys } from "@/features/fantasy/keys";
import type { FantasyRuleSet, FantasySetup, ScoringRunStatus } from "@/features/fantasy/types";
import type { Tournament } from "@/features/leagues/api";
import { toast } from "@/lib/sonner";
import { useAuth } from "@/providers/auth-provider";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import {
  FantasyFormError,
  FantasyRulesForm,
  fantasyRoleLabel,
} from "./fantasy-forms";
import { MatchCentreTabScroll, useMatchCentre } from "@/screens/management/match-centre-screen";
import { PageHeader, StatusPill, formatFixtureDateTime, type StatusTone } from "@/screens/management/match-centre-ui";

type Editor =
  | { kind: "rules" }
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

  const { refreshing, onRefresh } = usePullRefresh(async () => {
    if (!tournament || !session.user) return;
    const userId = session.user.id;
    await Promise.all([
      client.invalidateQueries({ queryKey: fantasyKeys.setup(userId, tournament.id, league.id) }),
      client.invalidateQueries({ queryKey: fantasyKeys.scoringRuns(userId, tournament.id, league.id) }),
    ]);
  });

  return (
    <MatchCentreTabScroll
      refreshing={refreshing}
      onRefresh={tournament ? onRefresh : undefined}
    >
      {(activeTournament) => (
        <>
          <PageHeader title="Fantasy setup" subtitle={activeTournament.name} wide={wide}
            action={<ActionButton size="compact" variant="secondary" disabled={refreshing} onPress={onRefresh}>Refresh</ActionButton>} />
          {!setup.data || setup.error ? (
            <FantasyQueryState label="Loading fantasy setup" paused={!setup.data && setup.isPaused} loading={setup.isLoading} error={setup.error}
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
  const { leagueId, id: tournamentId, timezone } = tournament;
  const [editor, setEditor] = useState<Editor | null>(null);

  const saveRules = useSaveFantasyRules(leagueId, tournamentId);
  const publish = usePublishFantasy(leagueId, tournamentId);

  function finish(message: string) {
    setEditor(null);
    toast.success(message);
  }

  const title = editor?.kind === "rules" ? "Scoring and squad rules" : "Open fantasy entries";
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
        <Text accessibilityRole="header" style={shared.cardTitle}>Player pool</Text>
        <Text style={shared.body}>
          {setup.poolSummary.activeRegistrations} eligible of {setup.poolSummary.totalRegistrations} registered · {setup.poolSummary.pricedActiveRegistrations} eligible with prices
        </Text>
        <ActionButton variant="secondary" onPress={() => router.push("/manage-matches/fantasy/player-pool")}>
          View player pool
        </ActionButton>
      </Card>

      <ScoringQueue tournament={tournament} canDrain={canDrain} />

      <BottomSheet open={editor !== null && canEdit} onClose={() => setEditor(null)} title={title}>
        {editor?.kind === "rules" && !setup.isFrozen ? (
          <FantasyRulesForm setup={setup} onSave={saveRules.mutateAsync} onSaved={() => finish("Fantasy rules saved")} />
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
        <ActionButton
          variant="secondary"
          loading={drain.isPending}
          onPress={() => drain.mutate(undefined, {
            onSuccess: ({ processed, failed }) => {
              if (failed) toast.error("Some scoring runs failed. Check the queue for details.");
              else if (!processed) toast.info("No scoring runs are waiting.");
              else toast.success("Scoring queue processed.");
            },
            onError: (error) => toast.error(error.message),
          })}
        >
          Process scoring queue
        </ActionButton>
      ) : null}
      {drain.data ? (
        <Text accessibilityLiveRegion="polite" style={shared.body}>
          {drain.data.processed} processed · {drain.data.completed} completed · {drain.data.failed} failed · {drain.data.superseded} superseded
        </Text>
      ) : null}
      {runs.error || !data.length ? (
        <FantasyQueryState label="Loading scoring runs" paused={!runs.data && runs.isPaused} loading={runs.isLoading} error={runs.error} empty="No scoring runs yet."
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
  grow: { flex: 1 },
});
