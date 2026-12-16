import {
  CricketGround,
  PlayerIdentity,
} from "@/screens/fantasy/cricket-ground";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { Shirt } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import {
  createRequestId,
  formatMoney,
  fromCents,
  isConflict,
  isNotFound,
  toCents,
} from "@/features/fantasy/format";
import {
  useFantasyEntry,
  useFantasyOverview,
  useSaveFantasySquad,
} from "@/features/fantasy/hooks";
import { isFantasyId } from "@/features/fantasy/invite-link";
import {
  continueInviteAfterSquad,
  usePendingFantasyInvite,
} from "@/features/fantasy/pending-invite";
import {
  draftPicks,
  makePoolPick,
  makeSquadDraft,
  reviewSquad,
  type SquadDraft,
} from "@/features/fantasy/squad-draft";
import type {
  FantasyOverview,
  FantasyPoolPlayer,
  SaveSquadInput,
} from "@/features/fantasy/types";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { ApiError } from "@/lib/api/api-error";
import { toast } from "@/lib/sonner";
import { useAuth } from "@/providers/auth-provider";
import { AuthField } from "@/screens/auth/auth-field";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { QueryState } from "@/screens/shared/query-state";
import {
  TournamentPicker,
  TournamentStart,
} from "@/screens/shared/tournament-picker";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import { fixtureOpponent, useEditableFixture } from "../editable-fixture";
import { FantasyPoolPicker, squadRoleLabel } from "./fantasy-squad-sheets";

type Panel =
  | { kind: "review" }
  | { kind: "player" | "pool" | "lineup"; index: number };
type SaveFeedback = { message: string; resolution: "reload" | "retry" };

export function SquadScreen({ transfers = false }: { transfers?: boolean }) {
  const { tournamentId: target } = useLocalSearchParams<{
    tournamentId?: string;
  }>();
  const { tournament } = useSpectatorTournament();
  if (isFantasyId(target)) {
    return (
      <TournamentSquad
        key={target}
        tournamentId={target}
        transfers={transfers}
      />
    );
  }
  return (
    <View style={shared.screen}>
      {tournament ? (
        <>
          <TournamentPicker />
          <TournamentSquad
            key={tournament.id}
            tournamentId={tournament.id}
            timezone={tournament.timezone}
            transfers={transfers}
          />
        </>
      ) : (
        <TournamentStart />
      )}
    </View>
  );
}

function TournamentSquad({
  tournamentId,
  timezone,
  transfers,
}: {
  tournamentId: string;
  timezone?: string;
  transfers: boolean;
}) {
  const focused = useIsFocused();
  const overview = useFantasyOverview(tournamentId, focused);
  const data = overview.data;
  if (!data || !data.isOpen) {
    const unavailable = isNotFound(overview.error) || data?.isOpen === false;
    return (
      <View style={shared.scroll}>
        <FantasyQueryState
          label="Loading squad"
          paused={!overview.data && overview.isPaused}
          loading={overview.isLoading}
          error={unavailable ? null : overview.error}
          empty={
            unavailable
              ? "Fantasy entries aren’t open for this tournament."
              : "Fantasy setup is unavailable."
          }
          retry={() => void overview.refetch()}
        />
        {unavailable ? (
          <ActionButton
            variant="secondary"
            onPress={() => void overview.refetch()}
          >
            Refresh fantasy status
          </ActionButton>
        ) : null}
      </View>
    );
  }

  if (transfers && !data.hasEntry) {
    return (
      <View style={[shared.scroll, styles.stack]}>
        <Text style={shared.body}>
          Build your squad before making transfers.
        </Text>
        {data.editableFixture ? (
          <ActionButton
            onPress={() =>
              router.replace({ pathname: "/squad", params: { tournamentId } })
            }
          >
            Build squad
          </ActionButton>
        ) : null}
      </View>
    );
  }

  return (
    <TournamentSquadEditor
      overview={data}
      overviewError={overview.error}
      timezone={data.timezone ?? timezone ?? "UTC"}
      refreshOverview={overview.refetch}
      transfers={transfers}
    />
  );
}

type OverviewState = {
  overview: FantasyOverview;
  transfers: boolean;
  overviewError: Error | null;
  timezone: string;
  refreshOverview: () => Promise<{
    data?: FantasyOverview;
    error: Error | null;
  }>;
};

function TournamentSquadEditor({
  overview,
  overviewError,
  timezone,
  refreshOverview,
  transfers,
}: OverviewState) {
  const { tournamentId, ruleSet } = overview;
  const focused = useIsFocused();
  const { bottom } = useSafeAreaInsets();
  const { session } = useAuth();
  const invite = usePendingFantasyInvite((state) => state.pending);
  const joiningGroup =
    invite?.squadTournamentId === tournamentId &&
    invite.accountId === session.user?.id;
  const entry = useFantasyEntry(tournamentId);
  const pullRefresh = usePullRefresh(() =>
    Promise.all([refreshOverview(), entry.refetch()]),
  );
  const fixture = overview.editableFixture;
  const match = useEditableFixture(
    tournamentId,
    fixture?.id,
    focused && transfers,
  );
  const [draftMatchId, setDraftMatchId] = useState(fixture?.id);
  const save = useSaveFantasySquad(tournamentId);
  const [baseline, setBaseline] = useState(entry.data);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const [retryInput, setRetryInput] = useState<SaveSquadInput>();
  const [reloading, setReloading] = useState(false);
  const submitting = useRef(false);
  const form = useForm<SquadDraft>({
    defaultValues: makeSquadDraft(ruleSet, baseline),
  });
  const { control, getValues, handleSubmit, reset, setValue, formState } = form;
  const [entryName, slots, captainId, viceCaptainId] = useWatch({
    control,
    name: ["entryName", "slots", "captainId", "viceCaptainId"],
  });
  const { isDirty, isSubmitting } = formState;
  const authoritative = entry.data ?? baseline;
  const hasEditableFixture = Boolean(fixture) && !isNotFound(overviewError);
  const missingEntry = !authoritative && isNotFound(entry.error);
  const canCreate =
    !overview.hasEntry &&
    !authoritative &&
    hasEditableFixture &&
    (entry.isSuccess || missingEntry);
  const editable =
    hasEditableFixture &&
    (canCreate ||
      Boolean(
        authoritative &&
        !authoritative.isLocked &&
        authoritative.matchId === fixture?.id,
      ));
  const busy =
    save.isPending || isSubmitting || reloading || Boolean(retryInput);
  const requiresReview = isDirty && draftMatchId !== fixture?.id;
  const canEditDraft =
    editable && !busy && !feedback?.resolution && !requiresReview;
  const loadError = overviewError ?? (missingEntry ? null : entry.error);
  const date = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  });

  const { refetch: refreshEntry } = entry;
  useEffect(() => {
    void refreshEntry();
  }, [fixture?.id, refreshEntry]);

  useEffect(() => {
    if (isDirty || busy || feedback?.resolution) return;
    setDraftMatchId(fixture?.id);
    if (
      entry.data &&
      entry.data !== baseline &&
      entry.data.version >= (baseline?.version ?? 0)
    ) {
      setBaseline(entry.data);
      reset(makeSquadDraft(ruleSet, entry.data));
    }
  }, [
    baseline,
    busy,
    entry.data,
    feedback?.resolution,
    fixture?.id,
    isDirty,
    reset,
    ruleSet,
  ]);

  const draft =
    editable || isDirty || retryInput
      ? { entryName, slots, captainId, viceCaptainId }
      : makeSquadDraft(ruleSet, authoritative);
  const review = reviewSquad(draft, ruleSet, baseline ?? authoritative);
  const pickedIds = new Set(review.players.map(({ id }) => id));
  const roleLimits = Object.entries(ruleSet.roleLimits);
  const teamCap = ruleSet.maxPerTeam;
  const roleLimitExceeded = roleLimits.some(([role, { min, max }]) => {
    const count = review.roleCounts.get(role) ?? 0;
    return count < min || count > max;
  });
  const teamCapExceeded =
    teamCap !== null &&
    [...review.teamCounts.values()].some(({ count }) => count > teamCap);
  const transferLabel =
    review.transfers === 1 ? "1 transfer" : `${review.transfers} transfers`;

  function updateSlots(next: SquadDraft["slots"], replacementIndex?: number) {
    const startingIds = new Set(
      next
        .filter(({ isStarting }) => isStarting)
        .map(({ player }) => player?.id),
    );
    const current = getValues();
    setValue("slots", next, { shouldDirty: true });
    for (const role of ["captainId", "viceCaptainId"] as const) {
      const previous = current[role];
      if (previous && startingIds.has(previous)) continue;

      const outgoing =
        replacementIndex === undefined
          ? undefined
          : current.slots[replacementIndex]?.player;
      const incoming =
        replacementIndex === undefined
          ? undefined
          : next[replacementIndex]?.player;
      const savedSlot = baseline?.picks.find(
        (pick) => pick.slot === (replacementIndex ?? -1) + 1,
      );
      const heldRole =
        role === "captainId" ? savedSlot?.isCaptain : savedSlot?.isViceCaptain;
      const inherits =
        transfers &&
        incoming &&
        startingIds.has(incoming.id) &&
        (previous ? previous === outgoing?.id : !outgoing && heldRole);
      if (previous || inherits)
        setValue(role, inherits ? incoming.id : null, { shouldDirty: true });
    }
    setFeedback(null);
    setPanel(null);
  }

  function pickPlayer(index: number, player: FantasyPoolPlayer | null) {
    const current = getValues("slots");
    if (
      !canEditDraft ||
      (player &&
        current.some(({ player: pick }) => pick?.id === player.registrationId))
    )
      return;
    updateSlots(
      current.map((slot, i) =>
        i === index
          ? { ...slot, player: player ? makePoolPick(player) : null }
          : slot,
      ),
      index,
    );
  }

  function setLeadership(id: string, role: "captainId" | "viceCaptainId") {
    if (!canEditDraft) return;
    const other = role === "captainId" ? "viceCaptainId" : "captainId";
    if (getValues(other) === id) setValue(other, null, { shouldDirty: true });
    setValue(
      role,
      role === "viceCaptainId" && getValues(role) === id ? null : id,
      { shouldDirty: true },
    );
    setFeedback(null);
    setPanel(null);
  }

  function switchLineup(source: number, target: number) {
    const current = getValues("slots");
    if (!canEditDraft) return;
    updateSlots(
      current.map((slot, index) =>
        index === source
          ? { ...slot, player: current[target]!.player }
          : index === target
            ? { ...slot, player: current[source]!.player }
            : slot,
      ),
    );
  }

  async function send(input: SaveSquadInput) {
    if (submitting.current) return;
    submitting.current = true;
    setFeedback(null);
    setPanel(null);
    try {
      const result = await save.mutateAsync(input);
      setBaseline(result);
      reset(makeSquadDraft(ruleSet, result));
      setRetryInput(undefined);
      toast.success(transfers ? "Transfers saved." : "Squad saved.");
      if (continueInviteAfterSquad(tournamentId, session.user?.id))
        router.replace("/fantasy-invite");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not save your squad.";
      const ambiguous =
        error instanceof ApiError &&
        (error.kind === "network" ||
          error.kind === "timeout" ||
          error.status >= 500);
      setRetryInput(ambiguous ? input : undefined);
      if (ambiguous || isConflict(error)) {
        setFeedback({ message, resolution: ambiguous ? "retry" : "reload" });
      } else {
        toast.error(message);
      }
    } finally {
      submitting.current = false;
    }
  }

  const submit = handleSubmit(async (values) => {
    if (
      !fixture ||
      !canEditDraft ||
      review.errors.length ||
      roleLimitExceeded ||
      teamCapExceeded
    )
      return;
    await send({
      matchId: fixture.id,
      entryName:
        baseline || authoritative ? undefined : values.entryName.trim(),
      expectedVersion: baseline?.version ?? authoritative?.version ?? 0,
      requestId: createRequestId(),
      picks: draftPicks(values),
    });
  });

  async function reloadSavedSquad(keepDraft = false) {
    setReloading(true);
    try {
      const [latestOverview, latestEntry] = await Promise.all([
        refreshOverview(),
        entry.refetch(),
      ]);
      if (latestOverview.error) throw latestOverview.error;
      if (
        latestEntry.error &&
        (latestOverview.data?.hasEntry || !isNotFound(latestEntry.error))
      ) {
        throw latestEntry.error;
      }
      const nextFixture = latestOverview.data?.editableFixture;
      if (
        keepDraft &&
        (!nextFixture ||
          (latestEntry.data && latestEntry.data.matchId !== nextFixture.id))
      ) {
        throw new Error(
          "The editable match changed. Refresh before reviewing this draft.",
        );
      }
      setBaseline(latestEntry.data);
      setDraftMatchId(nextFixture?.id);
      reset(
        makeSquadDraft(ruleSet, latestEntry.data),
        keepDraft ? { keepValues: true, keepDirty: true } : undefined,
      );
      setRetryInput(undefined);
      setFeedback(null);
    } catch (error) {
      setFeedback((current) => ({
        message:
          error instanceof Error
            ? error.message
            : "Could not reload your squad.",
        resolution: current?.resolution ?? "reload",
      }));
    } finally {
      setReloading(false);
    }
  }

  const slotIndex = panel && "index" in panel ? panel.index : undefined;
  const activeSlot =
    slotIndex !== undefined ? draft.slots[slotIndex] : undefined;
  const activePlayer = activeSlot?.player;
  const panelTitle =
    panel?.kind === "pool"
      ? activePlayer
        ? "Replace player"
        : "Add player"
      : panel?.kind === "review"
        ? "Review transfers"
        : panel?.kind === "lineup"
          ? "Swap starting and bench slots"
          : "Player details";

  const firstOpenSlot = draft.slots.findIndex((slot) => !slot.player);
  const hasValidDraft =
    canEditDraft &&
    isDirty &&
    review.errors.length === 0 &&
    !roleLimitExceeded &&
    !teamCapExceeded;
  const showTransferBar =
    transfers &&
    Boolean(authoritative) &&
    editable &&
    !feedback?.resolution &&
    !requiresReview;
  const baselinePicks = baseline?.picks ?? [];
  const baselineIds = new Set(
    baselinePicks.map((pick) => pick.tournamentPlayerId),
  );
  const incoming = review.players.filter(
    (player) => !baselineIds.has(player.id),
  );
  const outgoing = baselinePicks.filter(
    (pick) => !pickedIds.has(pick.tournamentPlayerId),
  );
  const onPitch = draft.slots.flatMap(({ player, isStarting }, index) =>
    player
      ? [
          {
            tournamentPlayerId: player.id,
            playerName: player.name,
            role: player.role,
            teamCode: player.teamCode,
            slot: index + 1,
            isStarting,
            isCaptain: draft.captainId === player.id,
            isViceCaptain: draft.viceCaptainId === player.id,
            priceLabel:
              review.budget === null ? undefined : formatMoney(player.price),
            opponent: match
              ? (fixtureOpponent(match, player.teamId) ?? null)
              : undefined,
          },
        ]
      : [],
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[shared.scroll, styles.stack]}
        refreshControl={
          <RefreshControl {...pullRefresh} tintColor={theme.colors.accent} />
        }
      >
        <Card style={transfers ? styles.transferHeader : styles.stack}>
          <Text accessibilityRole="header" style={shared.cardTitle}>
            {fixture ? `Match ${fixture.matchNumber}` : "Tournament squad"}
          </Text>
          {joiningGroup ? (
            <Text style={shared.body}>{overview.tournamentName}</Text>
          ) : null}
          <Text style={shared.body}>
            {fixture
              ? `Scheduled ${date.format(new Date(fixture.date))} · ${timezone}`
              : "Squad edits are closed. No upcoming fixture."}
          </Text>
          {joiningGroup ? (
            authoritative ? (
              <ActionButton
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  if (continueInviteAfterSquad(tournamentId, session.user?.id))
                    router.replace("/fantasy-invite");
                }}
              >
                Continue joining group
              </ActionButton>
            ) : (
              <Text style={shared.body}>
                Save your squad to continue joining the private group.
              </Text>
            )
          ) : null}
          {transfers && authoritative ? (
            <View style={styles.metrics}>
              <TransferMetric
                label="Transfers left"
                value={String(
                  Math.max(0, review.transfersRemaining - review.transfers),
                )}
              />
              <TransferMetric
                label="In this draft"
                value={String(review.transfers)}
              />
              {review.remaining !== null ? (
                <TransferMetric
                  label="Budget left"
                  value={formatMoney(fromCents(review.remaining))}
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        {loadError ? (
          <QueryState
            error={loadError}
            retry={() => {
              void refreshOverview();
              void entry.refetch();
            }}
          />
        ) : null}
        {!authoritative && !editable && !retryInput && !isDirty ? (
          loadError ? null : (
            <FantasyQueryState
              label="Loading squad"
              paused={!entry.data && entry.isPaused}
              loading={entry.isLoading}
              empty={
                overview.hasEntry
                  ? missingEntry
                    ? "No saved squad is available."
                    : "Squad unavailable."
                  : fixture
                    ? "Waiting for a connection to load your squad."
                    : "There is no upcoming match for a new entry."
              }
            />
          )
        ) : (
          <>
            {authoritative ? (
              transfers ? null : (
                <Text accessibilityRole="header" style={shared.cardTitle}>
                  {authoritative.entryName}
                </Text>
              )
            ) : (
              <AuthField
                control={control}
                name="entryName"
                label="Entry name"
                maxLength={100}
                editable={canEditDraft}
                onEdit={() => setFeedback(null)}
                rules={{
                  validate: (value) =>
                    (typeof value === "string" && !!value.trim()) ||
                    "Enter a name for your entry.",
                }}
              />
            )}

            {!transfers ? (
              <SquadLimits
                review={review}
                rules={ruleSet}
                editable={editable}
              />
            ) : null}
            {editable || isDirty || retryInput || authoritative ? (
              <>
                {draft.slots.every((slot) => slot.player) ||
                (transfers && authoritative) ? (
                  <CricketGround
                    players={onPitch}
                    squadView={transfers}
                    showPrice={transfers}
                    onSelect={(player) =>
                      setPanel({ kind: "player", index: player.slot - 1 })
                    }
                  />
                ) : (
                  ([true, false] as const).map((starting) => {
                    const positions = draft.slots
                      .map((slot, index) => ({ ...slot, index }))
                      .filter(
                        ({ isStarting, player }) =>
                          isStarting === starting &&
                          (editable || retryInput || player),
                      );
                    if (!positions.length) return null;
                    const filled = positions.filter(
                      ({ player }) => player,
                    ).length;
                    return (
                      <View key={String(starting)} style={styles.stack}>
                        <Text
                          accessibilityRole="header"
                          style={shared.cardTitle}
                        >
                          {starting ? "Starting lineup" : "Bench"}
                          {editable ? ` · ${filled}/${positions.length}` : ""}
                        </Text>
                        <View style={[styles.pitch, !starting && styles.bench]}>
                          {positions.map(({ player, index }) => {
                            const badge =
                              player?.id === draft.captainId
                                ? "Captain"
                                : player?.id === draft.viceCaptainId
                                  ? "Vice-captain"
                                  : null;
                            const label =
                              player?.name ??
                              `Add ${starting ? "starter" : "bench player"}`;
                            return (
                              <Pressable
                                key={index}
                                disabled={!canEditDraft}
                                accessibilityRole={
                                  canEditDraft ? "button" : undefined
                                }
                                accessibilityLabel={
                                  badge ? `${label}, ${badge}` : label
                                }
                                onPress={() =>
                                  setPanel({
                                    kind: player ? "player" : "pool",
                                    index,
                                  })
                                }
                                style={styles.slot}
                              >
                                <Shirt
                                  size={24}
                                  color={
                                    player
                                      ? theme.colors.accent
                                      : theme.colors.textMuted
                                  }
                                />
                                <View style={styles.grow}>
                                  <Text style={styles.playerName}>{label}</Text>
                                  {player ? (
                                    <Text style={shared.body}>
                                      {player.teamCode} ·{" "}
                                      {squadRoleLabel(player.role)}
                                      {review.budget === null
                                        ? ""
                                        : ` · ${formatMoney(player.price)}`}
                                    </Text>
                                  ) : null}
                                </View>
                                {badge ? (
                                  <Text style={styles.badge}>{badge}</Text>
                                ) : null}
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })
                )}
              </>
            ) : null}

            {editable && isDirty && !feedback?.resolution ? (
              <View style={styles.stack}>
                {review.errors.map((message) => (
                  <Text key={message} style={shared.body}>
                    {message}
                  </Text>
                ))}
                {roleLimitExceeded ? (
                  <Text style={shared.body}>Review the squad role limits.</Text>
                ) : null}
                {teamCapExceeded ? (
                  <Text style={shared.body}>
                    Your squad exceeds a team limit.
                  </Text>
                ) : null}
              </View>
            ) : null}
            {editable &&
            !showTransferBar &&
            !feedback?.resolution &&
            !requiresReview ? (
              <ActionButton
                loading={isSubmitting || save.isPending}
                disabled={!hasValidDraft}
                onPress={() => void submit()}
              >
                {authoritative
                  ? `Save squad · ${transferLabel}`
                  : "Create fantasy entry"}
              </ActionButton>
            ) : null}
          </>
        )}

        {feedback ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {feedback.message}
          </Text>
        ) : null}
        {retryInput ? (
          <>
            <Text style={shared.body}>
              The save may have reached the server. Retry the same save or
              reload your saved squad.
            </Text>
            <ActionButton
              loading={save.isPending}
              onPress={() => void send(retryInput)}
            >
              Retry same save
            </ActionButton>
          </>
        ) : null}
        {feedback?.resolution === "reload" || requiresReview ? (
          <>
            <Text style={shared.body}>
              Your draft is still here. Review it against the latest saved squad
              and editable match before saving again.
            </Text>
            {fixture ? (
              <ActionButton
                variant="secondary"
                loading={reloading}
                disabled={save.isPending || Boolean(retryInput)}
                onPress={() => void reloadSavedSquad(true)}
              >{`Review draft for Match ${fixture.matchNumber}`}</ActionButton>
            ) : null}
          </>
        ) : null}
        {feedback?.resolution || requiresReview ? (
          <ActionButton
            variant="secondary"
            loading={reloading}
            disabled={save.isPending}
            onPress={() => void reloadSavedSquad()}
          >
            Discard draft and load saved squad
          </ActionButton>
        ) : null}
      </ScrollView>

      {showTransferBar ? (
        <View
          style={[styles.transferBar, { paddingBottom: Math.max(bottom, 10) }]}
        >
          <View style={styles.grow}>
            <ActionButton
              variant="secondary"
              size="compact"
              disabled={!canEditDraft || firstOpenSlot < 0}
              onPress={() => setPanel({ kind: "pool", index: firstOpenSlot })}
            >
              Add player
            </ActionButton>
          </View>
          <View style={styles.grow}>
            <ActionButton
              size="compact"
              loading={busy && !retryInput}
              disabled={!hasValidDraft || review.transfers === 0}
              onPress={() => setPanel({ kind: "review" })}
            >
              Next
            </ActionButton>
          </View>
        </View>
      ) : null}

      <BottomSheet
        open={panel !== null}
        onClose={() => setPanel(null)}
        title={panelTitle}
      >
        {panel?.kind === "review" ? (
          <>
            <Text style={shared.body}>
              {transferLabel} ·{" "}
              {Math.max(0, review.transfersRemaining - review.transfers)} left
              after saving
            </Text>
            {outgoing.length ? (
              <TransferNames
                title="Players out"
                names={outgoing.map((pick) => pick.playerName)}
              />
            ) : null}
            {incoming.length ? (
              <TransferNames
                title="Players in"
                names={incoming.map((player) => player.name)}
              />
            ) : null}
            {incoming
              .filter(({ id }) => id === captainId || id === viceCaptainId)
              .map(({ id, name }) => (
                <Text key={id} style={shared.body}>
                  {name} takes over as{" "}
                  {id === captainId ? "captain" : "vice-captain"}.
                </Text>
              ))}
            {review.remaining !== null ? (
              <Text style={shared.body}>
                Budget left · {formatMoney(fromCents(review.remaining))}
              </Text>
            ) : null}
            <ActionButton
              disabled={!hasValidDraft || !review.transfers}
              onPress={() => void submit()}
            >
              Confirm transfers
            </ActionButton>
          </>
        ) : null}
        {panel?.kind === "pool" && canEditDraft ? (
          <>
            {review.remaining !== null ? (
              <View style={styles.bank}>
                <Text style={styles.bankText}>
                  Available for this slot ·{" "}
                  {formatMoney(
                    fromCents(
                      review.remaining + (toCents(activePlayer?.price) ?? 0),
                    ),
                  )}
                </Text>
              </View>
            ) : null}
            {activePlayer ? (
              <>
                <Text style={shared.body}>Outgoing player</Text>
                <PlayerIdentity
                  name={activePlayer.name}
                  team={activePlayer.teamCode}
                  role={squadRoleLabel(activePlayer.role)}
                  detail={
                    review.budget === null
                      ? undefined
                      : formatMoney(activePlayer.price)
                  }
                />
              </>
            ) : null}
            <FantasyPoolPicker
              tournamentId={tournamentId}
              teams={overview.poolTeams ?? []}
              pickedIds={pickedIds}
              budgeted={review.budget !== null}
              onPick={(player) => pickPlayer(panel.index, player)}
            />
          </>
        ) : null}
        {panel?.kind === "player" && activeSlot && activePlayer ? (
          <>
            <PlayerIdentity
              name={activePlayer.name}
              team={activePlayer.teamCode}
              role={squadRoleLabel(activePlayer.role)}
              detail={
                review.budget === null
                  ? undefined
                  : "Squad price · " + formatMoney(activePlayer.price)
              }
            />
            {canEditDraft ? (
              <>
                {!transfers && activeSlot.isStarting ? (
                  <>
                    <ActionButton
                      disabled={draft.captainId === activePlayer.id}
                      onPress={() =>
                        setLeadership(activePlayer.id, "captainId")
                      }
                    >
                      Make captain
                    </ActionButton>
                    <ActionButton
                      variant="secondary"
                      disabled={draft.captainId === activePlayer.id}
                      onPress={() =>
                        setLeadership(activePlayer.id, "viceCaptainId")
                      }
                    >
                      {draft.viceCaptainId === activePlayer.id
                        ? "Remove vice-captain"
                        : "Make vice-captain"}
                    </ActionButton>
                  </>
                ) : null}
                {!transfers &&
                slots.some(
                  ({ isStarting }) => activeSlot.isStarting !== isStarting,
                ) ? (
                  <ActionButton
                    variant="secondary"
                    onPress={() =>
                      setPanel({ kind: "lineup", index: panel.index })
                    }
                  >
                    {activeSlot.isStarting
                      ? "Move to bench"
                      : "Move to starting lineup"}
                  </ActionButton>
                ) : null}
                <ActionButton
                  variant="secondary"
                  onPress={() => setPanel({ kind: "pool", index: panel.index })}
                >
                  Select replacement
                </ActionButton>
                <ActionButton
                  variant="danger"
                  onPress={() => pickPlayer(panel.index, null)}
                >
                  Remove player
                </ActionButton>
              </>
            ) : null}
          </>
        ) : null}
        {panel?.kind === "lineup" && activeSlot && canEditDraft ? (
          <View style={styles.stack}>
            {slots.map(({ isStarting, player }, index) =>
              isStarting !== activeSlot.isStarting ? (
                <ActionButton
                  key={index}
                  variant="secondary"
                  onPress={() => switchLineup(panel.index, index)}
                >
                  {player
                    ? `Swap with ${player.name}`
                    : `Move to empty slot ${index + 1}`}
                </ActionButton>
              ) : null,
            )}
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

function TransferMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={shared.cardTitle}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function TransferNames({ title, names }: { title: string; names: string[] }) {
  return (
    <View style={styles.reviewNames}>
      <Text style={shared.cardTitle}>{title}</Text>
      <Text style={shared.body}>{names.join(", ")}</Text>
    </View>
  );
}

function SquadLimits({
  review,
  rules,
  editable,
}: {
  review: ReturnType<typeof reviewSquad>;
  rules: FantasyOverview["ruleSet"];
  editable: boolean;
}) {
  const [showLimits, setShowLimits] = useState(false);
  const { budget, spent, remaining, transfers, transfersRemaining } = review;
  const progress =
    budget === null
      ? 0
      : budget > 0
        ? Math.min(spent / budget, 1)
        : Number(spent > 0);
  return (
    <Card style={styles.stack}>
      {budget !== null && remaining !== null ? (
        <>
          <View style={styles.header}>
            <Text style={shared.cardTitle}>Squad budget</Text>
            <Text style={remaining < 0 ? styles.error : shared.body}>
              {formatMoney(fromCents(Math.abs(remaining)))}{" "}
              {remaining < 0 ? "over" : "left"}
            </Text>
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Budget spent"
            accessibilityValue={{
              text: `${fromCents(spent)} out of ${fromCents(budget)}`,
            }}
            style={styles.track}
          >
            <View
              style={[
                styles.bar,
                { width: `${progress * 100}%` },
                remaining < 0 && styles.overBudget,
              ]}
            />
          </View>
          <Text style={shared.body}>
            {fromCents(spent)} spent of {fromCents(budget)}
          </Text>
        </>
      ) : null}
      <Text style={shared.body}>
        {transfersRemaining}{" "}
        {transfersRemaining === 1 ? "transfer" : "transfers"} available
        {editable && transfers > 0 ? ` · ${transfers} used by this draft` : ""}
      </Text>
      {editable &&
      (rules.maxPerTeam !== null ||
        Object.keys(rules.roleLimits).length > 0) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showLimits }}
          onPress={() => setShowLimits(!showLimits)}
        >
          <Text style={styles.badge}>
            {showLimits ? "Hide squad limits" : "View squad limits"}
          </Text>
        </Pressable>
      ) : null}
      {editable && showLimits ? (
        <>
          {Object.entries(rules.roleLimits).map(([role, { min, max }]) => {
            const count = review.roleCounts.get(role) ?? 0;
            return (
              <Text
                key={role}
                style={count < min || count > max ? styles.error : shared.body}
              >
                {squadRoleLabel(role)} · {count} selected · {min}–{max} allowed
              </Text>
            );
          })}
          {rules.maxPerTeam !== null ? (
            <>
              <Text style={shared.body}>
                Maximum {rules.maxPerTeam} per team
              </Text>
              {Array.from(review.teamCounts, ([id, { code, count }]) => (
                <Text
                  key={id}
                  style={count > rules.maxPerTeam! ? styles.error : shared.body}
                >
                  {code} · {count}/{rules.maxPerTeam}
                </Text>
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stack: { gap: 12 },
  transferHeader: { alignItems: "center", gap: 6 },
  metrics: { flexDirection: "row", gap: 8, alignSelf: "stretch", marginTop: 4 },
  metric: {
    flex: 1,
    alignItems: "center",
    backgroundColor: theme.colors.deep,
    borderRadius: 10,
    padding: 6,
  },
  metricLabel: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.label,
    fontSize: 12,
    textAlign: "center",
  },
  transferBar: {
    flexDirection: "row",
    gap: 8,
    paddingTop: 9,
    paddingHorizontal: 18,
    backgroundColor: theme.colors.deep,
  },
  bank: { backgroundColor: theme.colors.accent, borderRadius: 10, padding: 10 },
  bankText: {
    color: theme.colors.ink,
    fontFamily: theme.fonts.label,
    fontSize: 16,
    textAlign: "center",
  },
  reviewNames: { gap: 3 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  grow: { flex: 1 },
  pitch: {
    gap: 6,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: theme.colors.border,
    padding: 8,
    backgroundColor: theme.colors.pitch,
  },
  bench: { backgroundColor: theme.colors.deep },
  slot: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: theme.colors.surface,
  },
  playerName: {
    color: theme.colors.text,
    fontFamily: theme.fonts.label,
    fontSize: 16,
  },
  badge: {
    color: theme.colors.accent,
    fontFamily: theme.fonts.label,
    fontSize: 13,
  },
  track: {
    height: 9,
    borderRadius: 5,
    backgroundColor: theme.colors.deep,
    overflow: "hidden",
  },
  bar: { height: 9, backgroundColor: theme.colors.accent },
  overBudget: { backgroundColor: theme.colors.warning },
  error: {
    color: theme.colors.warning,
    fontFamily: theme.fonts.label,
    fontSize: 14,
  },
});
