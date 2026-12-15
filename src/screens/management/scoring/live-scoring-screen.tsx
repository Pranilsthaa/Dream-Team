import { SegmentedControl } from "@expo/ui/community/segmented-control";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, CircleDot } from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { useLeagues } from "@/features/leagues/hooks";
import { replayOfflineScoring } from "@/features/leagues/offline-scorecard";
import { useOfflineScoringDraft } from "@/features/leagues/offline-scoring-storage";
import {
  dismissals,
  extras,
  matchResultLabel,
  oversLabel,
  publishMatchResult,
  recordScoringAction,
  scorecardPath,
  useStaffScorecard,
  type Innings,
  type ScoringAction,
} from "@/features/leagues/scoring";
import {
  saveSimulation,
  type Simulation,
} from "@/features/leagues/scoring-simulation";
import { syncOfflineScoring } from "@/features/leagues/sync-offline-scoring";
import { ApiError } from "@/lib/api/api-error";
import { toast } from "@/lib/sonner";
import { useAuth } from "@/providers/auth-provider";
import { QueryState } from "@/screens/shared/query-state";
import { ScorecardDetails } from "@/screens/shared/scorecard-details";
import {
  Card,
  LeagueChips,
  SectionHeading,
  dashboardStyles as shared,
} from "@/screens/shared/ui";
import { ScoringForm, type ScoringEditor } from "./scoring-form";
import { ScoringSimulationPanel } from "./scoring-simulation-panel";

type Params = {
  leagueId?: string;
  tournamentId?: string;
  fixtureId?: string;
};

const titles: Record<ScoringEditor, string> = {
  innings: "Start innings",
  bowler: "Choose bowler",
  batter: "Choose incoming batter",
  delivery: "Delivery details",
  undo: "Undo scoring action",
};

function exitScoring() {
  if (router.canGoBack()) router.back();
  else router.replace("/manage-matches");
}

function isId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
  );
}

export function LiveScoringScreen() {
  const params = useLocalSearchParams<Params>();
  const { leagueId, tournamentId, fixtureId } = params;
  return (
    <SafeAreaView style={shared.screen}>
      <ScrollView
        style={styles.page}
        contentContainerStyle={[shared.scroll, styles.content]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={exitScoring}
          style={styles.back}
        >
          <ArrowLeft size={18} color={theme.colors.accent} />
          <Text style={styles.label}>Match Centre</Text>
        </Pressable>
        {isId(leagueId) && isId(tournamentId) && isId(fixtureId) ? (
          <ScoringWorkspace
            key={fixtureId}
            path={scorecardPath(leagueId, tournamentId, fixtureId)}
            params={params}
          />
        ) : (
          <QueryState empty="Choose a fixture in Match Centre." />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ScoringWorkspace({ path, params }: { path: string; params: Params }) {
  const { session } = useAuth();
  const offline = useOfflineScoringDraft(
    session.user ? `${session.user.id}:${path}` : null,
  );
  const offlineDraft = offline.draft;
  const query = useStaffScorecard(path, !offlineDraft);
  const leagues = useLeagues();
  const league = leagues.data?.pages
    .flatMap((page) => page.data)
    .find((item) => item.id === params.leagueId);
  const canPublish = Boolean(
    league &&
    !leagues.error &&
    (league.ownerId === session.user?.id || league.viewerRole === "admin"),
  );
  const [publishVersion, setPublishVersion] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);
  const client = useQueryClient();
  const inFlight = useRef(false);
  const simulationTaps = useRef(0);
  const [simulationOpen, setSimulationOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const [minimumVersion, setMinimumVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{
    editor: ScoringEditor;
    version: number;
  } | null>(null);
  const [view, setView] = useState("live");
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [needsReview, setNeedsReview] = useState(false);
  const mutation = useMutation({
    mutationFn: ({
      version,
      action,
    }: {
      version: number;
      action: ScoringAction;
    }) => recordScoringAction(path, version, action),
    networkMode: "always",
    retry: false,
  });
  const localCard = useMemo(
    () =>
      offlineDraft &&
      replayOfflineScoring(offlineDraft.base, offlineDraft.actions),
    [offlineDraft],
  );
  const card = localCard ?? query.data;
  const editor =
    draft?.version === card?.version ? (draft?.editor ?? null) : null;
  const canWrite = Boolean(
    card &&
    (card.status === "live" || card.correcting) &&
    (offlineDraft ? !offlineDraft.pendingCount : !query.error && !needsReview),
  );
  const blocked =
    !offline.ready || busy || (!offlineDraft && query.isFetching) || !canWrite;

  async function reload(expected = minimumVersion) {
    const refreshed = await query.refetch();
    return (
      refreshed.isSuccess &&
      !!refreshed.data &&
      refreshed.data.version >= expected
    );
  }

  async function submit(action: ScoringAction) {
    if (!card || blocked || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      if (offlineDraft) {
        try {
          const actions =
            action.kind === "undo"
              ? offlineDraft.actions.slice(0, -1)
              : [...offlineDraft.actions, action];
          replayOfflineScoring(offlineDraft.base, actions);
          offline.save({ ...offlineDraft, actions });
          setDraft(null);
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Could not save this action offline.";
          if (editor) setFormError(message);
          else toast.error(message);
        }
        return;
      }
      let savedVersion: number;
      try {
        savedVersion = await mutation.mutateAsync({
          version: card.version,
          action,
        });
        setMinimumVersion(savedVersion);
      } catch (error) {
        if (error instanceof ApiError && error.status === 400) {
          const message = error.message;
          if (editor) setFormError(message);
          else toast.error(message);
          return;
        }
        setDraft(null);
        setNeedsReview(true);
        const refreshed = await reload();
        const message =
          error instanceof Error ? error.message : "The scoring action failed.";
        const instruction = refreshed
          ? "Review the refreshed scorecard before continuing."
          : "Refresh the scorecard before continuing.";
        setNotice(`${message} ${instruction}`);
        return;
      }
      setDraft(null);
      if (!(await reload(savedVersion))) {
        setNeedsReview(true);
        setNotice(
          "Action saved. Refresh and review the scorecard before recording another action.",
        );
      }
      void client.invalidateQueries({
        queryKey: ["staff-schedule"],
        refetchType: "none",
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function changeScoringMode(value: string) {
    if (!card || busy || inFlight.current || editor) return;
    setNotice("");
    if (value === "Offline" && !offlineDraft) {
      try {
        if (needsReview) {
          setNotice(
            "Review the online scorecard before starting an offline draft.",
          );
          return;
        }
        offline.save({ base: card, actions: [], pendingCount: 0 });
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not start offline scoring.",
        );
      }
    }
    if (value !== "Online" || !offlineDraft) return;
    if (offlineDraft.actions.length) {
      setNotice("Sync or discard the queued actions before switching online.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      if (await reload(offlineDraft.base.version)) offline.save(null);
      else
        setNotice("Connect to refresh the scorecard before switching online.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not switch online.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function syncDraft() {
    if (!offlineDraft?.actions.length || busy || inFlight.current || editor)
      return;
    inFlight.current = true;
    setBusy(true);
    setSyncing(true);
    setNotice("");
    try {
      const version = await syncOfflineScoring(
        path,
        offlineDraft,
        offline.save,
      );
      setMinimumVersion(version);
      const latest = await query.refetch();
      if (latest.isSuccess && latest.data && latest.data.version >= version) {
        offline.save({ base: latest.data, actions: [], pendingCount: 0 });
      }
      toast.success("Offline actions synced.");
      void client.invalidateQueries({
        queryKey: ["staff-schedule"],
        refetchType: "none",
      });
    } catch (error) {
      setNotice(
        error instanceof ApiError && error.status === 409
          ? "The online scorecard changed. Any remaining actions are still on this device."
          : error instanceof Error
            ? error.message
            : "Could not sync offline actions. Try again.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
      setSyncing(false);
    }
  }

  function discardDraft() {
    if (!offlineDraft || inFlight.current) return;
    try {
      offline.save(null);
      setDraft(null);
      setDiscardOpen(false);
      setNeedsReview(true);
      setNotice(
        "Offline draft discarded. Review the refreshed online scorecard.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not discard the offline draft.",
      );
    }
  }

  async function syncSimulation(plan: Simulation) {
    if (
      !card ||
      offlineDraft ||
      blocked ||
      inFlight.current ||
      plan.version !== card.version ||
      !plan.actions.length
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setSyncing(true);
    setNotice("");
    try {
      const version = await saveSimulation(path, plan);
      setMinimumVersion(version);
      const refreshed = await reload(version);
      setNeedsReview(!refreshed);
      if (refreshed) toast.success("Simulation synced.");
      else setNotice("Simulation synced. Refresh and review the scorecard before scoring again.");
    } catch (error) {
      setNeedsReview(true);
      const refreshed = await reload(plan.version);
      const message =
        error instanceof Error ? error.message : "Simulation sync failed.";
      setNotice(
        `${message} ${refreshed ? "Review the scorecard before continuing." : "Refresh and review the scorecard before continuing."}`,
      );
    } finally {
      void client.invalidateQueries({
        queryKey: ["staff-schedule"],
        refetchType: "none",
      });
      setSimulationOpen(false);
      inFlight.current = false;
      setBusy(false);
      setSyncing(false);
    }
  }

  async function publish() {
    if (
      !card ||
      offlineDraft ||
      !canPublish ||
      blocked ||
      inFlight.current ||
      publishVersion !== card.version
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setPublishing(true);
    setNotice("");
    try {
      const result = await publishMatchResult(path, publishVersion);
      setMinimumVersion(result.version);
      const refreshed = await reload(result.version);
      setNeedsReview(!refreshed);
      if (refreshed) {
        setView("card");
        toast.success("Official result published.");
      } else {
        setNotice("Result published. Refresh the scorecard to see it.");
      }
    } catch (error) {
      setNeedsReview(true);
      if (error instanceof ApiError && error.status === 403)
        void leagues.refetch();
      const refreshed = await reload(card.version);
      const message =
        error instanceof Error
          ? error.message
          : "Could not confirm publication.";
      setNotice(
        `${message} ${refreshed ? "Review the scorecard before continuing." : "Refresh the scorecard before continuing."}`,
      );
    } finally {
      void client.invalidateQueries({ queryKey: ["staff-schedule"] });
      void client.invalidateQueries({
        queryKey: ["public-schedule", params.tournamentId],
      });
      void client.invalidateQueries({
        queryKey: ["standings", params.tournamentId],
      });
      setPublishVersion(null);
      setPublishing(false);
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const refreshed = await reload();
      if (refreshed && needsReview)
        setNotice(
          "Scorecard refreshed. Review the latest action before continuing.",
        );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!card) {
    return (
      <>
        <SectionHeading>Scorecard</SectionHeading>
        <QueryState
          loading={query.isFetching}
          empty={
            card === null
              ? "Set the match lineups in Match Centre before scoring."
              : "Waiting for a connection."
          }
          error={query.error}
          retry={() => void refresh()}
        />
      </>
    );
  }

  const teams = [card.team1, card.team2];
  const teamName = (id: string) =>
    teams.find((item) => item.id === id)?.name ?? "Team";
  const playerName = (id: string | null) =>
    card.players.find((item) => item.id === id)?.name ?? "To select";
  const innings = card.innings.at(-1);
  const matchFinished = Boolean(innings?.closed && innings.number === 2);
  const editable = card.status === "live" || card.correcting;
  const waitingForPublication =
    !offlineDraft &&
    matchFinished &&
    editable &&
    (!card.official || card.correcting);
  const publishOpen =
    publishVersion !== null &&
    (publishing ||
      (canPublish && waitingForPublication && publishVersion === card.version));
  const nextEditor = nextScoringStep(innings);
  const open = (kind: ScoringEditor) => {
    setFormError("");
    setDraft({ editor: kind, version: card.version });
  };
  const title = card.status === "live" ? "Live scoring" : "Scorecard";
  const resultLabel = card.official && matchResultLabel(card.official, card);
  const canAcknowledge =
    !offlineDraft &&
    needsReview &&
    !query.error &&
    card.version >= minimumVersion;

  return (
    <>
      <View style={styles.row}>
        <CircleDot size={16} color={theme.colors.accent} />
        <Text style={styles.label}>
          {card.correcting
            ? "CORRECTION IN PROGRESS"
            : card.status.toUpperCase()}
        </Text>
      </View>
      {card.status === "live" ? (
        <Text
          accessibilityRole="header"
          style={styles.title}
          onPress={() => {
            if (offlineDraft || blocked || inFlight.current || editor) return;
            simulationTaps.current += 1;
            if (simulationTaps.current === 8) {
              simulationTaps.current = 0;
              setSimulationOpen(true);
            }
          }}
        >
          {title}
        </Text>
      ) : (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      )}
      <Text style={shared.body}>
        {teams.map((team) => team.name).join(" v ")} · {card.overs} overs per
        side
      </Text>
      {editable || offlineDraft ? (
        <>
          <Text style={styles.label}>Scoring mode</Text>
          <SegmentedControl
            accessibilityLabel="Scoring mode"
            appearance="dark"
            values={["Online", "Offline"]}
            selectedIndex={offlineDraft ? 1 : 0}
            enabled={
              offline.available &&
              !busy &&
              !editor &&
              (!query.isFetching || !!offlineDraft)
            }
            onValueChange={(value) => void changeScoringMode(value)}
            style={styles.modePicker}
          />
        </>
      ) : null}
      {offlineDraft ? (
        <Card style={styles.card}>
          <Text style={shared.body}>
            {offlineDraft.actions.length
              ? `${offlineDraft.actions.length} unsynced ${offlineDraft.actions.length === 1 ? "action" : "actions"} on this device`
              : "New actions are saved on this device."}
          </Text>
          {offlineDraft.pendingCount > 0 && !syncing ? (
            <Text style={shared.body}>
              Retry sync to confirm the previous upload before scoring again.
            </Text>
          ) : null}
          {offlineDraft.actions.length ? (
            <>
              <ActionButton
                disabled={busy || !!editor}
                loading={syncing}
                onPress={() => void syncDraft()}
              >
                Sync offline actions
              </ActionButton>
              <ActionButton
                variant="secondary"
                disabled={busy || !!editor}
                onPress={() => setDiscardOpen(true)}
              >
                Discard offline draft
              </ActionButton>
            </>
          ) : null}
        </Card>
      ) : null}
      <LeagueChips
        items={[
          { id: "live", name: "Match" },
          { id: "card", name: "Scorecard" },
        ]}
        selected={view}
        onSelect={setView}
      />
      {!offlineDraft && query.error ? (
        <QueryState error={query.error} retry={() => void refresh()} />
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
      {canAcknowledge ? (
        <ActionButton
          variant="secondary"
          disabled={busy || query.isFetching}
          onPress={() => {
            setNeedsReview(false);
            setNotice("");
          }}
        >
          I reviewed the scorecard
        </ActionButton>
      ) : null}
      {waitingForPublication ? (
        <>
          <Text style={styles.label}>
            Both innings complete · result awaiting publication
          </Text>
          {canPublish ? (
            <ActionButton
              disabled={blocked}
              onPress={() => setPublishVersion(card.version)}
            >
              Publish result
            </ActionButton>
          ) : (
            <Text style={shared.body}>
              A league owner or admin can publish the official result.
            </Text>
          )}
        </>
      ) : null}
      {view === "card" ? (
        innings ? (
          <>
            {card.official ? (
              <Text style={styles.label}>
                Official result
                {resultLabel ? ` · ${resultLabel}` : ""}
              </Text>
            ) : null}
            <ScorecardDetails
              card={card}
              defaultInnings="first"
              finished={!editable}
              showFielding
              deliveryLimit={12}
            />
          </>
        ) : (
          <QueryState empty="The scorecard will populate when an innings starts." />
        )
      ) : (
        <>
          {innings ? (
            <InningsSummary innings={innings} teamName={teamName} />
          ) : (
            <Text style={shared.body}>
              Lineups confirmed. No innings started.
            </Text>
          )}
          {innings && !innings.closed ? (
            <>
              <Card style={styles.card}>
                <Text style={shared.body}>
                  Striker · {playerName(innings.strikerId)}
                </Text>
                <Text style={shared.body}>
                  Non-striker · {playerName(innings.nonStrikerId)}
                </Text>
                <Text style={shared.body}>
                  Bowler · {playerName(innings.bowlerId)}
                </Text>
                {innings.freeHit ? (
                  <Text style={styles.label}>FREE HIT</Text>
                ) : null}
              </Card>
              <OverStrip innings={innings} />
            </>
          ) : null}
          {editable && nextEditor && nextEditor !== "delivery" ? (
            <ActionButton onPress={() => open(nextEditor)} disabled={blocked}>
              {nextEditor === "innings" && innings
                ? "Start second innings"
                : titles[nextEditor]}
            </ActionButton>
          ) : null}
          {editable && nextEditor === "delivery" ? (
            <>
              <SectionHeading>Score delivery</SectionHeading>
              <View style={styles.runPad}>
                {[0, 1, 2, 3, 4, 6].map((runs) => (
                  <View style={styles.run} key={runs}>
                    <ActionButton
                      disabled={blocked}
                      onPress={() =>
                        void submit({
                          kind: "deliveries",
                          delivery: {
                            batRuns: runs,
                            ...(runs === 4 || runs === 6
                              ? { boundary: runs }
                              : {}),
                          },
                        })
                      }
                    >
                      {String(runs)}
                    </ActionButton>
                  </View>
                ))}
              </View>
              <ActionButton
                variant="secondary"
                disabled={blocked}
                onPress={() => open("delivery")}
              >
                Extras or wicket
              </ActionButton>
            </>
          ) : null}
          {editable &&
          (offlineDraft
            ? offlineDraft.actions.length > 0
            : card.innings.length > 0) ? (
            <ActionButton
              variant="secondary"
              disabled={blocked}
              onPress={() => open("undo")}
            >
              Undo last action
            </ActionButton>
          ) : null}
          {innings ? (
            <RecentDeliveries innings={innings} playerName={playerName} />
          ) : null}
        </>
      )}
      {!offlineDraft ? (
        <ActionButton
          variant="secondary"
          disabled={busy || query.isFetching}
          onPress={() => void refresh()}
        >
          Refresh scorecard
        </ActionButton>
      ) : null}
      <BottomSheet
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Discard offline draft"
        description="This removes queued actions from this device. Actions already received by the server remain on the scorecard."
      >
        <ActionButton variant="danger" onPress={discardDraft}>
          Discard draft
        </ActionButton>
      </BottomSheet>
      <BottomSheet
        open={publishOpen}
        onClose={() => setPublishVersion(null)}
        title="Publish official result"
        description="Publish the scorecard and player stats, and mark the fixture complete."
      >
        {publishOpen ? (
          <ActionButton
            loading={publishing}
            disabled={blocked}
            onPress={() => void publish()}
          >
            Confirm publication
          </ActionButton>
        ) : null}
      </BottomSheet>
      <BottomSheet
        open={simulationOpen}
        onClose={() => setSimulationOpen(false)}
        title="Match simulator"
      >
        {simulationOpen ? (
          <ScoringSimulationPanel
            card={card}
            teamName={teamName}
            busy={blocked}
            syncing={syncing}
            sync={syncSimulation}
          />
        ) : null}
      </BottomSheet>
      <BottomSheet
        open={editor !== null}
        onClose={() => setDraft(null)}
        title={editor ? titles[editor] : ""}
        description={
          editor === "undo"
            ? offlineDraft
              ? "Remove the latest unsynced scoring action from this device."
              : "Reverse the latest saved scoring action, including a delivery or player selection."
            : undefined
        }
      >
        {editor ? (
          <>
            {formError ? (
              <Text accessibilityRole="alert" style={styles.notice}>
                {formError}
              </Text>
            ) : null}
            <ScoringForm
              key={`${editor}-${card.version}`}
              editor={editor}
              card={card}
              innings={innings}
              teams={teams}
              busy={blocked}
              submit={submit}
            />
          </>
        ) : null}
      </BottomSheet>
    </>
  );
}

function nextScoringStep(innings?: Innings): ScoringEditor | null {
  if (!innings) return "innings";
  if (innings.closed) return innings.number === 1 ? "innings" : null;
  if (!innings.strikerId || !innings.nonStrikerId) return "batter";
  if (!innings.bowlerId) return "bowler";
  return "delivery";
}

function InningsSummary({
  innings,
  teamName,
}: {
  innings: Innings;
  teamName: (id: string) => string;
}) {
  return (
    <Card style={styles.card}>
      <Text style={styles.label}>
        {teamName(innings.battingTeamId)} · Innings {innings.number}
      </Text>
      <Text style={styles.score}>
        {innings.runs}/{innings.wickets}
      </Text>
      <Text style={shared.body}>
        {oversLabel(innings.legalBalls)} overs · {innings.extras} extras
        {innings.target === null ? "" : ` · Target ${innings.target}`}
      </Text>
      {innings.closed ? (
        <Text style={shared.body}>Innings complete</Text>
      ) : null}
    </Card>
  );
}

function OverStrip({ innings }: { innings: Innings }) {
  const over = Math.floor(innings.legalBalls / 6);
  const current = innings.balls.filter((item) => item.over === over);
  const balls = current.length
    ? current
    : innings.balls.filter((item) => item.over === over - 1);
  return (
    <Card style={styles.card}>
      <Text style={shared.cardTitle}>
        {current.length || !balls.length ? "This over" : "Last over"}
      </Text>
      <View style={styles.runPad}>
        {balls.map((ball) => (
          <Text
            key={ball.sequence}
            style={styles.ball}
            accessibilityLabel={
              ball.dismissal
                ? "Wicket"
                : ball.extra
                  ? `${ball.runs} runs with extras`
                  : `${ball.runs} runs`
            }
          >
            {ball.dismissal ? "W" : ball.extra ? `${ball.runs}*` : ball.runs}
          </Text>
        ))}
        {!balls.length ? (
          <Text style={shared.body}>No deliveries yet</Text>
        ) : null}
      </View>
    </Card>
  );
}

function RecentDeliveries({
  innings,
  playerName,
}: {
  innings: Innings;
  playerName: (id: string | null) => string;
}) {
  if (!innings.balls.length) return null;
  return (
    <>
      <SectionHeading>Recent deliveries</SectionHeading>
      <Card style={styles.card}>
        {innings.balls
          .slice(-12)
          .reverse()
          .map((ball) => (
            <Text key={ball.sequence} style={shared.body}>
              {ball.over}.{ball.ballInOver} · {playerName(ball.bowlerId)} to{" "}
              {playerName(ball.strikerId)} · {ball.runs}{" "}
              {ball.runs === 1 ? "run" : "runs"}
              {ball.extra
                ? ` · ${extras.find((item) => item.id === ball.extra)?.name}`
                : ""}
              {ball.dismissal
                ? ` · ${playerName(ball.dismissedPlayerId ?? null)} · ${dismissals.find((item) => item.id === ball.dismissal)?.name}`
                : ""}
            </Text>
          ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  modePicker: { minHeight: 44 },
  page: { width: "100%", maxWidth: 640, alignSelf: "center" },
  content: { gap: 12 },
  back: {
    minHeight: 44,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: {
    color: theme.colors.accent,
    fontFamily: theme.fonts.label,
    fontSize: 14,
  },
  title: {
    color: theme.colors.text,
    fontFamily: theme.fonts.display,
    fontSize: 42,
  },
  score: {
    color: theme.colors.accent,
    fontFamily: theme.fonts.display,
    fontSize: 46,
  },
  notice: { color: theme.colors.warning, fontFamily: theme.fonts.label },
  runPad: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  run: { flexGrow: 1, flexBasis: "25%" },
  ball: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: theme.colors.deep,
    color: theme.colors.accent,
    fontFamily: theme.fonts.label,
  },
  card: { gap: 8 },
});
