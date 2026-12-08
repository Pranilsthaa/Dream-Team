import { CricketGround, PlayerIdentity } from "@/screens/fantasy/cricket-ground";
import { Check, ChevronDown, Shirt } from "lucide-react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { createRequestId, formatMoney, fromCents, toCents, isConflict, isNotFound } from "@/features/fantasy/format";
import { useFantasyEntry, useFantasyOverview, useSaveFantasySquad } from "@/features/fantasy/hooks";
import { isFantasyId } from "@/features/fantasy/invite-link";
import { continueInviteAfterSquad, usePendingFantasyInvite } from "@/features/fantasy/pending-invite";
import type { FantasyOverview, FantasyOverviewRound, FantasyPoolPlayer, SaveSquadInput } from "@/features/fantasy/types";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { ApiError } from "@/lib/api/api-error";
import { useAuth } from "@/providers/auth-provider";
import { AuthField } from "@/screens/auth/auth-field";
import { draftPicks, makePoolPick, makeSquadDraft, reviewSquad, type SquadDraft } from "@/features/fantasy/squad-draft";
import { FantasyPoolPicker, FantasyTransferHistory, squadRoleLabel } from "./fantasy-squad-sheets";
import { QueryState } from "@/screens/shared/query-state";
import { TournamentPicker } from "@/screens/shared/tournament-picker";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";

type Panel = { kind: "rounds" | "history" } | { kind: "player" | "pool" | "lineup"; index: number };
type SaveFeedback = { message: string; resolution?: "reload" | "retry" };

export function SquadScreen() {
  const { tournamentId: target } = useLocalSearchParams<{ tournamentId?: string }>();
  const { tournament, query } = useSpectatorTournament();
  if (isFantasyId(target)) {
    return <TournamentSquad key={target} tournamentId={target} />;
  }
  return (
    <View style={shared.screen}>
      {tournament ? (
        <>
          <TournamentPicker />
          <TournamentSquad key={tournament.id} tournamentId={tournament.id} timezone={tournament.timezone} />
        </>
      ) : (
        <View style={shared.scroll}>
          <QueryState loading={query.isLoading} error={query.error}
            empty={query.data ? "No published tournaments yet." : "Waiting for a connection."}
            retry={() => void query.refetch()} />
        </View>
      )}
    </View>
  );
}

function TournamentSquad({ tournamentId, timezone }: { tournamentId: string; timezone?: string }) {
  const overview = useFantasyOverview(tournamentId);
  const data = overview.data;
  const defaultRound = data?.editableRound ?? data?.rounds.at(-1);
  if (!data || !defaultRound) {
    const unavailable = isNotFound(overview.error);
    return (
      <View style={shared.scroll}>
        <QueryState loading={overview.isLoading} error={unavailable ? null : overview.error}
          empty={unavailable ? "Fantasy entries aren’t open for this tournament." : "No fantasy rounds are available."}
          retry={() => void overview.refetch()} />
        {unavailable ? <ActionButton variant="secondary" onPress={() => void overview.refetch()}>Refresh fantasy status</ActionButton> : null}
      </View>
    );
  }

  return <TournamentRounds overview={data} overviewError={overview.error}
    defaultRound={defaultRound} timezone={data.timezone ?? timezone ?? "UTC"} refreshOverview={overview.refetch} />;
}

type OverviewState = {
  overview: FantasyOverview;
  overviewError: Error | null;
  timezone: string;
  refreshOverview: () => Promise<{ data?: FantasyOverview; error: Error | null }>;
};

function TournamentRounds({
  defaultRound, ...context
}: OverviewState & { defaultRound: FantasyOverviewRound }) {
  const [selectedRoundId, setSelectedRoundId] = useState(defaultRound.id);
  const round = context.overview.rounds.find(({ id }) => id === selectedRoundId) ?? defaultRound;
  return (
    <RoundSquad key={round.id} {...context} round={round} chooseRound={setSelectedRoundId} />
  );
}

function RoundSquad({
  overview,
  overviewError,
  round,
  timezone,
  chooseRound,
  refreshOverview,
}: OverviewState & {
  round: FantasyOverviewRound;
  chooseRound: (id: string) => void;
}) {
  const { tournamentId, ruleSet } = overview;
  const { session } = useAuth();
  const invite = usePendingFantasyInvite((state) => state.pending);
  const joiningGroup = invite?.squadTournamentId === tournamentId && invite.accountId === session.user?.id;
  const entry = useFantasyEntry(tournamentId, round.id);
  const save = useSaveFantasySquad(tournamentId);
  const [baseline, setBaseline] = useState(entry.data);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const [saved, setSaved] = useState(false);
  const [retryInput, setRetryInput] = useState<SaveSquadInput>();
  const [reloading, setReloading] = useState(false);
  const submitting = useRef(false);
  const form = useForm<SquadDraft>({ defaultValues: makeSquadDraft(ruleSet, baseline) });
  const { control, getValues, handleSubmit, reset, setValue, formState } = form;
  const [entryName, slots, captainId, viceCaptainId] = useWatch({
    control, name: ["entryName", "slots", "captainId", "viceCaptainId"],
  });
  const { isDirty, isSubmitting } = formState;
  const authoritative = entry.data ?? baseline;
  const isOpenRound = overview.editableRound?.id === round.id && !round.isLocked && !isNotFound(overviewError);
  const canCreate = !overview.hasEntry && !authoritative && isOpenRound;
  const editable = !authoritative?.isLocked && isOpenRound && (Boolean(authoritative) || canCreate);
  const busy = save.isPending || isSubmitting || reloading;
  const canEditDraft = editable && !busy && !feedback?.resolution;
  const missingEntry = !authoritative && isNotFound(entry.error);
  const locked = round.isLocked || authoritative?.isLocked;
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });

  useEffect(() => {
    if (entry.data && entry.data !== baseline && entry.data.version >= (baseline?.version ?? 0)
      && !isDirty && !busy && !feedback?.resolution) {
      setBaseline(entry.data);
      reset(makeSquadDraft(ruleSet, entry.data));
    }
  }, [baseline, busy, entry.data, feedback?.resolution, isDirty, reset, ruleSet]);

  const draft = editable || retryInput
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
  const teamCapExceeded = teamCap !== null && [...review.teamCounts.values()].some(({ count }) => count > teamCap);
  const transferLabel = review.transfers === 1 ? "1 transfer" : `${review.transfers} transfers`;

  function updateSlots(next: SquadDraft["slots"]) {
    const startingIds = new Set(next.filter(({ isStarting }) => isStarting).map(({ player }) => player?.id));
    const current = getValues();
    setValue("slots", next, { shouldDirty: true });
    if (current.captainId && !startingIds.has(current.captainId)) setValue("captainId", null, { shouldDirty: true });
    if (current.viceCaptainId && !startingIds.has(current.viceCaptainId)) setValue("viceCaptainId", null, { shouldDirty: true });
    setSaved(false);
    setFeedback(null);
    setPanel(null);
  }

  function pickPlayer(index: number, player: FantasyPoolPlayer | null) {
    const current = getValues("slots");
    if (!canEditDraft || (player && current.some(({ player: pick }) => pick?.id === player.registrationId))) return;
    updateSlots(current.map((slot, i) => i === index ? { ...slot, player: player ? makePoolPick(player) : null } : slot));
  }

  function setLeadership(id: string, role: "captainId" | "viceCaptainId") {
    if (!canEditDraft) return;
    const other = role === "captainId" ? "viceCaptainId" : "captainId";
    if (getValues(other) === id) setValue(other, null, { shouldDirty: true });
    setValue(role, role === "viceCaptainId" && getValues(role) === id ? null : id, { shouldDirty: true });
    setFeedback(null);
    setSaved(false);
    setPanel(null);
  }

  function switchLineup(source: number, target: number) {
    const current = getValues("slots");
    if (!canEditDraft) return;
    updateSlots(current.map((slot, index) => index === source ? { ...slot, player: current[target]!.player }
      : index === target ? { ...slot, player: current[source]!.player } : slot));
  }

  async function send(input: SaveSquadInput) {
    if (submitting.current) return;
    submitting.current = true;
    setFeedback(null);
    setSaved(false);
    try {
      const result = await save.mutateAsync(input);
      setBaseline(result);
      reset(makeSquadDraft(ruleSet, result));
      setRetryInput(undefined);
      setSaved(true);
      if (continueInviteAfterSquad(tournamentId, session.user?.id)) router.replace("/fantasy-invite");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save your squad.";
      const ambiguous = error instanceof ApiError && (error.kind === "network" || error.kind === "timeout" || error.status >= 500);
      setRetryInput(ambiguous ? input : undefined);
      setFeedback({ message, resolution: ambiguous ? "retry" : isConflict(error) ? "reload" : undefined });
      if (isConflict(error)) void refreshOverview();
    } finally {
      submitting.current = false;
    }
  }

  const submit = handleSubmit(async (values) => {
    if (!canEditDraft || review.errors.length || roleLimitExceeded || teamCapExceeded) return;
    await send({
      roundId: round.id,
      entryName: baseline || authoritative ? undefined : values.entryName.trim(),
      expectedVersion: baseline?.version ?? authoritative?.version ?? 0,
      requestId: createRequestId(),
      picks: draftPicks(values),
    });
  });

  async function reloadSavedSquad() {
    setReloading(true);
    try {
      const [latestOverview, latestEntry] = await Promise.all([refreshOverview(), entry.refetch()]);
      if (latestOverview.error) throw latestOverview.error;
      if (latestEntry.error && (latestOverview.data?.hasEntry || !isNotFound(latestEntry.error))) {
        throw latestEntry.error;
      }
      setBaseline(latestEntry.data);
      reset(makeSquadDraft(ruleSet, latestEntry.data));
      setRetryInput(undefined);
      setFeedback(null);
      setSaved(false);
    } catch (error) {
      setFeedback((current) => ({
        message: error instanceof Error ? error.message : "Could not reload your squad.",
        resolution: current?.resolution ?? "reload",
      }));
    } finally {
      setReloading(false);
    }
  }

  const slotIndex = panel && "index" in panel ? panel.index : undefined;
  const activeSlot = slotIndex !== undefined ? draft.slots[slotIndex] : undefined;
  const activePlayer = activeSlot?.player;
  const status = locked ? "Locked" : editable ? "Open for edits" : "Read-only";
  const panelTitle = panel?.kind === "rounds" ? "Choose round"
    : panel?.kind === "pool" ? (activePlayer ? "Select replacement" : "Add player")
    : panel?.kind === "history" ? "Transfer history"
    : panel?.kind === "lineup" ? "Swap starting and bench slots"
    : "Player details";

  return (
    <View style={styles.screen}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[shared.scroll, styles.stack]}
        refreshControl={<RefreshControl refreshing={entry.isRefetching} tintColor={theme.colors.accent}
          onRefresh={() => { void refreshOverview(); void entry.refetch(); }} />}>
        <Card style={styles.stack}>
          <View style={styles.header}>
            <View style={styles.grow}>
              <Text accessibilityRole="header" style={shared.cardTitle}>{round.name}</Text>
              {joiningGroup ? <Text style={shared.body}>{overview.tournamentName}</Text> : null}
              <Text style={shared.body}>Round {round.number} · {status}</Text>
            </View>
            <ActionButton size="compact" variant="secondary" disabled={busy || Boolean(retryInput)}
              icon={<ChevronDown size={16} color={theme.colors.accent} />} onPress={() => setPanel({ kind: "rounds" })}>
              Rounds
            </ActionButton>
          </View>
          <Text style={shared.body}>Deadline · {date.format(new Date(round.deadline))} · {timezone}</Text>
          {authoritative?.isCarriedForward ? (
            <Text style={shared.body}>Squad carried forward from a previous round.</Text>
          ) : null}
          {overview.hasEntry || authoritative ? (
            <ActionButton variant="secondary" size="compact" onPress={() => setPanel({ kind: "history" })}>Transfer history</ActionButton>
          ) : null}
          {joiningGroup ? (
            authoritative ? <ActionButton variant="secondary" disabled={busy} onPress={() => {
              if (continueInviteAfterSquad(tournamentId, session.user?.id)) router.replace("/fantasy-invite");
            }}>Continue joining group</ActionButton>
            : <Text style={shared.body}>Save your squad to continue joining the private group.</Text>
          ) : null}
        </Card>

        {overviewError || (entry.error && !missingEntry) ? (
          <QueryState error={overviewError ?? entry.error} retry={() => { void refreshOverview(); void entry.refetch(); }} />
        ) : null}
        {!authoritative && !editable && !retryInput ? (
          <QueryState
            loading={entry.isLoading}
            empty={overview.hasEntry
              ? missingEntry ? "No squad for this round. Your entry may have started in a later round." : "Squad unavailable."
              : overview.editableRound ? "Initial squads can be created in the next editable round." : "There is no open round for a new entry."}
          />
        ) : (
          <>
            {authoritative ? (
              <Text accessibilityRole="header" style={shared.cardTitle}>{authoritative.entryName}</Text>
            ) : (
              <AuthField control={control} name="entryName" label="Entry name" maxLength={100} editable={canEditDraft}
                onEdit={() => { setSaved(false); setFeedback(null); }}
                rules={{ validate: (value) => (typeof value === "string" && !!value.trim()) || "Enter a name for your entry." }} />
            )}

            <SquadLimits review={review} rules={ruleSet} editable={editable} />
            {editable || retryInput || authoritative ? (
              <>
                {draft.slots.every(slot => slot.player) ? (
                  <CricketGround players={draft.slots.flatMap(({ player, isStarting }, index) => player ? [{
                    tournamentPlayerId: player.id, playerName: player.name, role: player.role, teamCode: player.teamCode,
                    slot: index + 1, isStarting, isCaptain: draft.captainId === player.id, isViceCaptain: draft.viceCaptainId === player.id,
                    priceLabel: review.budget === null ? undefined : formatMoney(player.price),
                  }] : [])} onSelect={player => setPanel({ kind: "player", index: player.slot - 1 })} />
                ) : ([true, false] as const).map((starting) => {
                  const positions = draft.slots.map((slot, index) => ({ ...slot, index }))
                    .filter(({ isStarting, player }) => isStarting === starting && (editable || retryInput || player));
                  if (!positions.length) return null;
                  const filled = positions.filter(({ player }) => player).length;
                  return (
                    <View key={String(starting)} style={styles.stack}>
                      <Text accessibilityRole="header" style={shared.cardTitle}>
                        {starting ? "Starting lineup" : "Bench"}{editable ? ` · ${filled}/${positions.length}` : ""}
                      </Text>
                      <View style={[styles.pitch, !starting && styles.bench]}>
                        {positions.map(({ player, index }) => {
                          const badge = player?.id === draft.captainId ? "Captain" : player?.id === draft.viceCaptainId ? "Vice-captain" : null;
                          const label = player?.name ?? `Add ${starting ? "starter" : "bench player"}`;
                          return (
                            <Pressable key={index} disabled={!canEditDraft} accessibilityRole={canEditDraft ? "button" : undefined}
                              accessibilityLabel={badge ? `${label}, ${badge}` : label}
                              onPress={() => setPanel({ kind: player ? "player" : "pool", index })} style={styles.slot}>
                              <Shirt size={24} color={player ? theme.colors.accent : theme.colors.textMuted} />
                              <View style={styles.grow}>
                                <Text style={styles.playerName}>{label}</Text>
                                {player ? <Text style={shared.body}>
                                  {player.teamCode} · {squadRoleLabel(player.role)}{review.budget === null ? "" : ` · ${formatMoney(player.price)}`}
                                </Text> : null}
                              </View>
                              {badge ? <Text style={styles.badge}>{badge}</Text> : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </>
            ) : null}

            {editable && isDirty && !feedback?.resolution ? (
              <View style={styles.stack}>
                {review.errors.map((message) => <Text key={message} style={shared.body}>{message}</Text>)}
                {roleLimitExceeded ? <Text style={shared.body}>Review the squad role limits.</Text> : null}
                {teamCapExceeded ? <Text style={shared.body}>Your squad exceeds a team limit.</Text> : null}
              </View>
            ) : null}
            {editable && !feedback?.resolution ? (
              <ActionButton loading={busy} disabled={!isDirty || review.errors.length > 0 || roleLimitExceeded || teamCapExceeded}
                onPress={() => void submit()}>
                {authoritative ? `Save squad · ${transferLabel}` : "Create fantasy entry"}
              </ActionButton>
            ) : null}
          </>
        )}

        {feedback ? <Text accessibilityRole="alert" style={styles.error}>{feedback.message}</Text> : null}
        {retryInput ? (
          <>
            <Text style={shared.body}>The save may have reached the server. Retry the same save or reload your saved squad.</Text>
            <ActionButton loading={busy} onPress={() => void send(retryInput)}>Retry same save</ActionButton>
          </>
        ) : null}
        {feedback?.resolution === "reload" ? (
          <Text style={shared.body}>Reloading replaces your draft with the latest saved squad.</Text>
        ) : null}
        {feedback?.resolution ? (
          <ActionButton variant="secondary" loading={reloading} disabled={save.isPending}
            onPress={() => void reloadSavedSquad()}>Reload saved squad</ActionButton>
        ) : null}
        {saved ? <Text accessibilityLiveRegion="polite" style={shared.body}>Squad saved.</Text> : null}
      </ScrollView>

      <BottomSheet open={panel !== null} onClose={() => setPanel(null)} title={panelTitle}>
        {panel?.kind === "rounds" ? (
          <View style={styles.stack}>
            {isDirty ? <Text style={shared.body}>Changing rounds discards unsaved squad edits.</Text> : null}
            {overview.rounds.map((item) => (
              <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === round.id }}
                style={styles.slot} onPress={() => { setPanel(null); chooseRound(item.id); }}>
                <View style={styles.grow}>
                  <Text style={styles.playerName}>{item.number}. {item.name}</Text>
                  <Text style={shared.body}>{item.isLocked ? "Locked" : item.id === overview.editableRound?.id ? "Editable" : "Upcoming"}</Text>
                </View>
                {item.id === round.id ? <Check size={20} color={theme.colors.accent} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
        {panel?.kind === "history" ? <FantasyTransferHistory tournamentId={tournamentId} timezone={timezone} /> : null}
        {panel?.kind === "pool" && canEditDraft ? (
          <>
            {activePlayer ? <Text style={shared.cardTitle}>Outgoing · {activePlayer.name}</Text> : null}
            {review.remaining !== null ? <Text style={shared.body}>Available for this slot · {fromCents(review.remaining + (toCents(activePlayer?.price) ?? 0))}</Text> : null}
          <FantasyPoolPicker tournamentId={tournamentId} teams={overview.poolTeams ?? []} pickedIds={pickedIds}
            budgeted={review.budget !== null} onPick={(player) => pickPlayer(panel.index, player)} />
          </>
        ) : null}
        {panel?.kind === "player" && activeSlot && activePlayer ? (
          <>
            <PlayerIdentity name={activePlayer.name} team={activePlayer.teamCode} role={squadRoleLabel(activePlayer.role)}
              detail={review.budget === null ? undefined : "Squad price · " + formatMoney(activePlayer.price)} />
            {canEditDraft ? <>
            {activeSlot.isStarting ? (
              <>
                <ActionButton disabled={draft.captainId === activePlayer.id}
                  onPress={() => setLeadership(activePlayer.id, "captainId")}>Make captain</ActionButton>
                <ActionButton variant="secondary" disabled={draft.captainId === activePlayer.id}
                  onPress={() => setLeadership(activePlayer.id, "viceCaptainId")}>
                  {draft.viceCaptainId === activePlayer.id ? "Remove vice-captain" : "Make vice-captain"}
                </ActionButton>
              </>
            ) : null}
            {slots.some(({ isStarting }) => activeSlot.isStarting !== isStarting) ? (
              <ActionButton variant="secondary" onPress={() => setPanel({ kind: "lineup", index: panel.index })}>
                {activeSlot.isStarting ? "Move to bench" : "Move to starting lineup"}
              </ActionButton>
            ) : null}
            <ActionButton variant="secondary" onPress={() => setPanel({ kind: "pool", index: panel.index })}>Select replacement</ActionButton>
            <ActionButton variant="danger" onPress={() => pickPlayer(panel.index, null)}>Remove player</ActionButton>
            </> : null}
          </>
        ) : null}
        {panel?.kind === "lineup" && activeSlot && canEditDraft ? (
          <View style={styles.stack}>
            {slots.map(({ isStarting, player }, index) => isStarting !== activeSlot.isStarting ? (
              <ActionButton key={index} variant="secondary" onPress={() => switchLineup(panel.index, index)}>
                {player ? `Swap with ${player.name}` : `Move to empty slot ${index + 1}`}
              </ActionButton>
            ) : null)}
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

function SquadLimits({
  review, rules, editable,
}: {
  review: ReturnType<typeof reviewSquad>;
  rules: FantasyOverview["ruleSet"];
  editable: boolean;
}) {
  const [showLimits, setShowLimits] = useState(false);
  const { budget, spent, remaining, transfers, transfersRemaining } = review;
  const progress = budget === null ? 0 : budget > 0 ? Math.min(spent / budget, 1) : Number(spent > 0);
  return (
    <Card style={styles.stack}>
      {budget !== null && remaining !== null ? (
        <>
          <View style={styles.header}>
            <Text style={shared.cardTitle}>Squad budget</Text>
            <Text style={remaining < 0 ? styles.error : shared.body}>
              {formatMoney(fromCents(Math.abs(remaining)))} {remaining < 0 ? "over" : "left"}
            </Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel="Budget spent"
            accessibilityValue={{ text: `${fromCents(spent)} out of ${fromCents(budget)}` }} style={styles.track}>
            <View style={[styles.bar, { width: `${progress * 100}%` }, remaining < 0 && styles.overBudget]} />
          </View>
          <Text style={shared.body}>{fromCents(spent)} spent of {fromCents(budget)}</Text>
        </>
      ) : null}
      <Text style={shared.body}>
        {transfersRemaining} {transfersRemaining === 1 ? "transfer" : "transfers"} available
        {editable && transfers > 0 ? ` · ${transfers} used by this draft` : ""}
      </Text>
      {editable && (rules.maxPerTeam !== null || Object.keys(rules.roleLimits).length > 0) ?
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showLimits }} onPress={() => setShowLimits(!showLimits)}>
          <Text style={styles.badge}>{showLimits ? "Hide squad limits" : "View squad limits"}</Text>
        </Pressable> : null}
      {editable && showLimits ? (
        <>
          {Object.entries(rules.roleLimits).map(([role, { min, max }]) => {
            const count = review.roleCounts.get(role) ?? 0;
            return <Text key={role} style={count < min || count > max ? styles.error : shared.body}>
              {squadRoleLabel(role)} · {count} selected · {min}–{max} allowed
            </Text>;
          })}
          {rules.maxPerTeam !== null ? (
            <>
              <Text style={shared.body}>Maximum {rules.maxPerTeam} per team</Text>
              {Array.from(review.teamCounts, ([id, { code, count }]) => (
                <Text key={id} style={count > rules.maxPerTeam! ? styles.error : shared.body}>{code} · {count}/{rules.maxPerTeam}</Text>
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
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  grow: { flex: 1 },
  pitch: { gap: 6, borderRadius: 16, borderWidth: 2, borderColor: theme.colors.border, padding: 8, backgroundColor: theme.colors.pitch },
  bench: { backgroundColor: theme.colors.deep },
  slot: {
    minHeight: 56, flexDirection: "row", alignItems: "center", gap: 10, padding: 10,
    borderRadius: 10, backgroundColor: theme.colors.surface,
  },
  playerName: { color: theme.colors.text, fontFamily: theme.fonts.label, fontSize: 16 },
  badge: { color: theme.colors.accent, fontFamily: theme.fonts.label, fontSize: 13 },
  track: { height: 9, borderRadius: 5, backgroundColor: theme.colors.deep, overflow: "hidden" },
  bar: { height: 9, backgroundColor: theme.colors.accent },
  overBudget: { backgroundColor: theme.colors.warning },
  error: { color: theme.colors.warning, fontFamily: theme.fonts.label, fontSize: 14 },
});
