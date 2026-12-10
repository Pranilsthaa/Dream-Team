import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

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
  LineupPlaceholder,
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
}: {
  overview: FantasyOverview;
  matches: FantasyMatchPoints[];
  initialMatch?: string;
  focused: boolean;
  loadingPoints: boolean;
}) {
  const schedule = usePublicSchedule(overview.tournamentId, "all", focused);
  const {
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isPaused,
  } = schedule;
  useEffect(() => {
    if (
      focused &&
      hasNextPage &&
      !isFetching &&
      !isFetchNextPageError &&
      !isPaused
    ) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    fetchNextPage,
    focused,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isPaused,
  ]);

  const fixtures = schedule.data?.pages.flatMap((page) => page.data) ?? [];
  const [choice, setChoice] = useState(initialMatch);
  const editable = overview.editableFixture;
  const live = fixtures.find((fixture) => fixture.status === "live");
  const id =
    choice ??
    editable?.id ??
    live?.id ??
    matches.at(-1)?.matchId ??
    fixtures[0]?.id;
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
    (editable?.id === id ? editable.matchNumber : undefined) ??
    entry.data?.matchNumber;
  const label =
    matchNumber != null
      ? `Match ${matchNumber}`
      : id
        ? "Match lineup"
        : "Tournament squad";
  const matchOrder = new Map<string, { matchNumber: number; date?: string }>();
  for (const match of matches) {
    matchOrder.set(match.matchId, {
      matchNumber: match.matchNumber,
      date: match.lockedAt ?? undefined,
    });
  }
  if (editable) matchOrder.set(editable.id, editable);
  for (const item of fixtures) matchOrder.set(item.id, item);
  if (id && matchNumber != null && !matchOrder.has(id)) {
    matchOrder.set(id, { matchNumber });
  }
  const ordered = Array.from(matchOrder).sort(([, a], [, b]) => {
    if (a.date && b.date) {
      return (
        Date.parse(a.date) - Date.parse(b.date) || a.matchNumber - b.matchNumber
      );
    }
    // An undated lineup follows dated fixtures in the fallback list.
    return Number(!a.date) - Number(!b.date) || a.matchNumber - b.matchNumber;
  });
  const index = ordered.findIndex(([matchId]) => matchId === id);
  const loadingSchedule = hasNextPage && !isFetchNextPageError && !isPaused;
  const previous =
    index > 0 && !loadingSchedule ? ordered[index - 1][0] : undefined;
  const next =
    index >= 0 && !loadingSchedule ? ordered[index + 1]?.[0] : undefined;
  const canEdit = Boolean(
    id &&
    id === editable?.id &&
    !snapshot &&
    (!fixture || fixture.status === "upcoming"),
  );
  if (schedule.isLoading || (!id && loadingPoints)) {
    return (
      <LineupPlaceholder
        loadingHeader
        startingSize={overview.ruleSet.startingSize}
        squadSize={overview.ruleSet.squadSize}
      />
    );
  }
  const status =
    fixture?.status ?? (editable?.id === id ? "upcoming" : undefined);
  let scoreNote: string | undefined;
  if (snapshot?.recalculationPending) {
    scoreNote = "Recalculation pending";
  } else if (!snapshot) {
    if (status === "upcoming") scoreNote = "Upcoming";
    else if (status === "cancelled") scoreNote = "Cancelled";
    else if (loadingPoints) scoreNote = "Loading points";
  }
  return (
    <View style={styles.stack}>
      <View style={styles.matchHeader}>
        <View style={styles.matchNavigation}>
          <MatchArrow
            direction="previous"
            onPress={previous ? () => setChoice(previous) : undefined}
          />
          <View style={styles.matchHeading}>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={styles.matchTitle}
            >
              {label}
            </Text>
            {fixture ? (
              <Text style={styles.matchTeams}>
                {fixtureTitle(fixture)}
                {status === "live" ? " · Live" : ""}
              </Text>
            ) : null}
          </View>
          <MatchArrow
            direction="next"
            onPress={next ? () => setChoice(next) : undefined}
          />
        </View>
        {id ? (
          <View style={styles.scoreCard} accessibilityLiveRegion="polite">
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width="100%" height="100%">
                <Defs>
                  <LinearGradient
                    id="match-score"
                    x1="0%"
                    y1="100%"
                    x2="100%"
                    y2="0%"
                  >
                    <Stop offset="0" stopColor="#8FD991" />
                    <Stop offset="1" stopColor="#E2F797" />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#match-score)" />
              </Svg>
            </View>
            <Text style={styles.score}>
              {snapshot ? formatPoints(snapshot.points) : "—"}
            </Text>
            <Text style={styles.scoreLabel}>Match points</Text>
            {scoreNote ? (
              <Text style={styles.scoreNote}>{scoreNote}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {loadingSchedule || (hasNextPage && isPaused) ? (
        <Text accessibilityLiveRegion="polite" style={styles.scheduleNotice}>
          {isPaused
            ? "Waiting for a connection to load matches…"
            : "Loading matches…"}
        </Text>
      ) : null}
      {schedule.error || (!id && !loadingSchedule) ? (
        <FantasyQueryState
          label="Loading matches"
          paused={!schedule.data && schedule.isPaused}
          error={schedule.error}
          empty={id ? undefined : "No published matches."}
          retry={() =>
            void (isFetchNextPageError ? fetchNextPage() : schedule.refetch())
          }
        />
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
    </View>
  );
}

function MatchArrow({
  direction,
  onPress,
}: {
  direction: "previous" | "next";
  onPress?: () => void;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        direction === "previous" ? "Previous match" : "Next match"
      }
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
    >
      <Icon size={25} color={onPress ? colors.text : "#526B59"} />
    </Pressable>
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
  const scores = new Map(
    snapshot?.picks.map((pick) => [
      pick.tournamentPlayerId,
      pick.effectivePoints,
    ]),
  );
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
      return (
        <LineupPlaceholder
          startingSize={overview.ruleSet.startingSize}
          squadSize={overview.ruleSet.squadSize}
        />
      );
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
  matchHeader: { alignItems: "center", gap: 5 },
  matchNavigation: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    maxWidth: 320,
  },
  matchHeading: { flex: 1, alignItems: "center" },
  matchTitle: {
    fontFamily: fonts.display,
    color: colors.text,
    fontSize: 29,
    textAlign: "center",
  },
  matchTeams: {
    color: colors.accent,
    fontFamily: fonts.label,
    fontSize: 15,
    textAlign: "center",
  },
  scheduleNotice: {
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 13,
    textAlign: "center",
  },
  arrow: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
  arrowPressed: { backgroundColor: colors.surface },
  scoreCard: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 132,
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 16,
    overflow: "hidden",
  },
  score: {
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 53,
  },
  scoreLabel: { color: colors.ink, fontFamily: fonts.label, fontSize: 15 },
  scoreNote: { color: "#285239", fontFamily: fonts.body, fontSize: 12, marginTop: 3 },
  meta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14 },
  error: { color: colors.warning, fontFamily: fonts.label },
});
