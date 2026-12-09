import { ChevronDown } from "lucide-react-native";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import {
  formatPoints,
  isConflict,
  isNotFound,
} from "@/features/fantasy/format";
import { useFantasyEntry, useSaveFantasySquad } from "@/features/fantasy/hooks";
import { changeLineup } from "@/features/fantasy/lineup";
import type {
  FantasyMatchPoints,
  FantasyOverview,
  SquadPick,
} from "@/features/fantasy/types";
import { usePublicSchedule, type Fixture } from "@/features/leagues/schedule";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";
import { router } from "expo-router";
import {
  CricketGround,
  PlayerIdentity,
  type GroundPlayer,
} from "../cricket-ground";

function fixtureTitle(f: Fixture) {
  return f.team1.code + " v " + f.team2.code;
}

export function MatchLineup({
  overview,
  matches,
  initialMatch,
  focused,
  loadingPoints,
  timezone,
}: {
  overview: FantasyOverview;
  matches: FantasyMatchPoints[];
  initialMatch?: string;
  focused: boolean;
  loadingPoints: boolean;
  timezone: string;
}) {
  const schedule = usePublicSchedule(overview.tournamentId, "all", focused);
  const fixtures = schedule.data?.pages.flatMap((page) => page.data) ?? [];
  const [choice, setChoice] = useState(initialMatch);
  const [picker, setPicker] = useState(false);
  const editable = overview.editableFixture;
  const live = fixtures.find((fixture) => fixture.status === "live");
  const id = choice ?? editable?.id ?? live?.id ?? matches.at(-1)?.matchId;
  const fixture = fixtures.find((item) => item.id === id);
  const snapshot = matches.find((match) => match.matchId === id);
  const entry = useFantasyEntry(
    overview.tournamentId,
    id,
    focused && overview.hasEntry,
  );
  const matchNumber =
    fixture?.matchNumber ??
    snapshot?.matchNumber ??
    entry.data?.matchNumber ??
    (editable?.id === id ? editable?.matchNumber : undefined);
  const scheduledAt =
    fixture?.date ?? (editable?.id === id ? editable?.date : undefined);
  const label = fixture
    ? fixtureTitle(fixture)
    : matchNumber != null
      ? `Match ${matchNumber}`
      : id
        ? "Match lineup"
        : "Tournament squad";
  const canEdit = Boolean(
    id &&
    id === editable?.id &&
    !snapshot &&
    (!fixture || fixture.status === "upcoming"),
  );
  function choose(value: string) {
    setChoice(value);
    setPicker(false);
  }
  if (schedule.isLoading || (!id && loadingPoints)) {
    return <Text accessibilityLiveRegion="polite" style={shared.body}>Loading match…</Text>;
  }
  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Switch match, " + label}
        onPress={() => setPicker(true)}
        style={styles.switcher}
      >
        <View style={styles.grow}>
          {fixture ? (
            <Text style={styles.kicker}>MATCH {matchNumber}</Text>
          ) : null}
          <Text style={styles.matchTitle}>{label}</Text>
          {scheduledAt ? (
            <Text style={styles.meta}>
              {new Date(scheduledAt).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
                timeZone: timezone,
              })}
              {fixture ? ` · ${fixture.status}` : ""}
            </Text>
          ) : null}
        </View>
        <ChevronDown color={theme.colors.accent} />
      </Pressable>
      {snapshot ? (
        <Text style={shared.body}>
          {formatPoints(snapshot.points)} match points
          {snapshot.recalculationPending ? " · Recalculation pending" : ""}
        </Text>
      ) : null}
      <FixtureGround
        key={id ?? "current"}
        overview={overview}
        matchId={id}
        snapshot={snapshot}
        entry={entry}
        canEdit={canEdit}
        onSelectPlayer={() => {
          if (id) setChoice(id);
        }}
      />
      <BottomSheet
        open={picker}
        onClose={() => setPicker(false)}
        title="Switch match"
      >
        {editable && !fixtures.some((fixture) => fixture.id === editable.id) ? (
          <ActionButton variant="secondary" onPress={() => choose(editable.id)}>
            {`Match ${editable.matchNumber} · Manage lineup`}
          </ActionButton>
        ) : null}
        {fixtures.map((f) => (
          <Pressable
            key={f.id}
            accessibilityRole="button"
            accessibilityState={{ selected: id === f.id }}
            style={[styles.option, id === f.id && styles.selected]}
            onPress={() => choose(f.id)}
          >
            <Text style={styles.kicker}>
              MATCH {f.matchNumber} · {f.status.toUpperCase()}
            </Text>
            <Text style={shared.cardTitle}>{fixtureTitle(f)}</Text>
          </Pressable>
        ))}
        {matches
          .filter((m) => !fixtures.some((f) => f.id === m.matchId))
          .map((m) => (
            <ActionButton
              key={m.matchId}
              variant="secondary"
              onPress={() => choose(m.matchId)}
            >
              {"Match " +
                m.matchNumber +
                " · " +
                formatPoints(m.points) +
                " pts"}
            </ActionButton>
          ))}
        {schedule.error ||
        (!fixtures.length && !editable && !matches.length) ? (
          <FantasyQueryState
            label="Loading matches"
            paused={!schedule.data && schedule.isPaused}
            loading={schedule.isLoading}
            error={schedule.error}
            empty="No published matches."
            retry={() => void schedule.refetch()}
          />
        ) : null}
        {schedule.hasNextPage ? (
          <ActionButton
            variant="secondary"
            loading={schedule.isFetchingNextPage}
            onPress={() => void schedule.fetchNextPage()}
          >
            More matches
          </ActionButton>
        ) : null}
      </BottomSheet>
    </View>
  );
}

function FixtureGround({
  overview,
  matchId,
  snapshot,
  entry,
  canEdit,
  onSelectPlayer,
}: {
  overview: FantasyOverview;
  matchId?: string;
  snapshot?: FantasyMatchPoints;
  entry: ReturnType<typeof useFantasyEntry>;
  canEdit: boolean;
  onSelectPlayer: () => void;
}) {
  const save = useSaveFantasySquad(overview.tournamentId);
  const [selection, select] = useState<{ id: string; version?: number }>();
  const [swapping, setSwapping] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const squad = entry.data;
  const editable =
    canEdit && squad && !squad.isLocked && squad.matchId === matchId;
  const scores = new Map(snapshot?.picks.map((pick) => [pick.tournamentPlayerId, pick.effectivePoints]));
  const players: GroundPlayer[] = (squad?.picks ?? []).map((pick) => ({
    ...pick,
    points: scores.get(pick.tournamentPlayerId),
  }));
  const player = players.find((p) => p.tournamentPlayerId === selection?.id);
  const saved = squad?.picks.find(
    (p) => p.tournamentPlayerId === selection?.id,
  );
  function close() {
    select(undefined);
    setSwapping(false);
  }
  async function apply(change: Parameters<typeof changeLineup>[2]) {
    if (!matchId || !editable || !saved || busy.current) return;
    if (squad.version !== selection?.version) {
      close();
      setError("The lineup changed. Review it and select the player again.");
      return;
    }
    busy.current = true;
    try {
      await save.mutateAsync({
        matchId,
        expectedVersion: squad.version,
        picks: changeLineup(squad.picks, saved, change),
      });
      setError("");
      close();
    } catch (cause) {
      if (!isConflict(cause)) await entry.refetch();
      close();
      setError(
        isConflict(cause)
          ? "The saved lineup or editable match changed. Review the team before trying again."
          : cause instanceof Error
            ? cause.message
            : "Could not save the lineup. Review it before trying again.",
      );
    } finally {
      busy.current = false;
    }
  }
  if (!players.length) {
    if (overview.hasEntry && entry.isLoading) {
      return <Text accessibilityLiveRegion="polite" style={shared.body}>Loading lineup…</Text>;
    }
    if (!overview.hasEntry && canEdit)
      return (
        <ActionButton
          onPress={() =>
            router.push({
              pathname: "/squad",
              params: { tournamentId: overview.tournamentId },
            })
          }
        >
          Build your squad
        </ActionButton>
      );
    return (
      <FantasyQueryState
        label="Loading lineup"
        paused={!entry.data && entry.isPaused}
        error={isNotFound(entry.error) ? null : entry.error}
        empty={
          matchId
            ? "You had no saved lineup for this match."
            : "You have no saved tournament squad."
        }
        retry={() => void entry.refetch()}
      />
    );
  }
  return (
    <View style={styles.stack}>
      <CricketGround
        players={players}
        onSelect={(p) => {
          if (busy.current) return;
          onSelectPlayer();
          select({ id: p.tournamentPlayerId, version: squad?.version });
          setSwapping(false);
        }}
      />
      {squad?.isLocked && matchId ? (
        <Text style={styles.meta}>Locked lineup</Text>
      ) : null}
      {editable ? (
        <Text style={styles.meta}>
          {squad.transfersRemaining} tournament transfers left · Lineup changes
          are free
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <BottomSheet
        open={Boolean(player)}
        onClose={close}
        title={swapping ? "Choose a substitute" : "Player details"}
      >
        {player && !swapping ? (
          <PlayerIdentity
            name={player.playerName}
            team={player.teamCode}
            role={player.role}
            detail={[
              player.isStarting ? "Starter" : "Substitute",
              player.isCaptain
                ? "Captain"
                : player.isViceCaptain
                  ? "Vice-captain"
                  : "",
              player.points === undefined
                ? ""
                : formatPoints(player.points) + " match points",
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        ) : null}
        {player && editable && saved ? (
          swapping ? (
            <>
              <Text style={shared.body}>
                Swap with {player.playerName}. The incoming starter takes the
                outgoing player’s captaincy, if any.
              </Text>
              {squad.picks
                .filter((p) => p.isStarting !== saved.isStarting)
                .map((p: SquadPick) => (
                  <ActionButton
                    key={p.tournamentPlayerId}
                    variant="secondary"
                    disabled={save.isPending}
                    onPress={() =>
                      void apply({ kind: "substitute", partner: p })
                    }
                  >
                    {p.playerName}
                  </ActionButton>
                ))}
            </>
          ) : (
            <>
              {player.isStarting ? (
                <>
                  <ActionButton
                    disabled={save.isPending || player.isCaptain}
                    onPress={() => void apply({ kind: "captain" })}
                  >
                    Make captain
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    disabled={
                      save.isPending ||
                      player.isViceCaptain ||
                      (player.isCaptain &&
                        !squad.picks.some((p) => p.isViceCaptain))
                    }
                    onPress={() => void apply({ kind: "vice" })}
                  >
                    Make vice-captain
                  </ActionButton>
                </>
              ) : null}
              {squad.picks.some((p) => p.isStarting !== saved.isStarting) ? (
                <ActionButton
                  variant="secondary"
                  disabled={save.isPending}
                  onPress={() => setSwapping(true)}
                >
                  Substitute
                </ActionButton>
              ) : null}
            </>
          )
        ) : null}
      </BottomSheet>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  stack: { gap: 8 },
  grow: { flex: 1 },
  switcher: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 10,
    borderRadius: 14,
    backgroundColor: colors.deep,
  },
  kicker: {
    fontFamily: fonts.label,
    color: colors.accent,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  matchTitle: { fontFamily: fonts.display, color: colors.text, fontSize: 29 },
  meta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14 },
  option: {
    gap: 4,
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  selected: { borderLeftWidth: 4, borderColor: colors.accent },
  error: { color: colors.warning, fontFamily: fonts.label },
});
