import { router } from "expo-router";
import { ChevronDown } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { formatPoints, isNotFound } from "@/features/fantasy/format";
import { useFantasyEntry, useSaveFantasySquad } from "@/features/fantasy/hooks";
import { changeLineup } from "@/features/fantasy/lineup";
import type { FantasyMatchPoints, FantasyOverview, SquadPick } from "@/features/fantasy/types";
import { usePublicSchedule, type Fixture } from "@/features/leagues/schedule";
import { QueryState } from "@/screens/shared/query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";
import { CricketGround, PlayerIdentity, type GroundPlayer } from "../cricket-ground";

function fixtureTitle(f: Fixture) {
  return f.team1.code + " v " + f.team2.code;
}

export function MatchLineup({
  overview,
  matches,
  initialMatch,
  focused,
  timezone,
}: {
  overview: FantasyOverview;
  matches: FantasyMatchPoints[];
  initialMatch?: string;
  focused: boolean;
  timezone: string;
}) {
  const schedule = usePublicSchedule(overview.tournamentId, "all", focused);
  const fixtures = schedule.data?.pages.flatMap((page) => page.data) ?? [];
  const [choice, setChoice] = useState(initialMatch);
  const [picker, setPicker] = useState(false);
  const editable = overview.editableRound;
  const live = fixtures.find((f) => f.status === "live" && f.roundId);
  const next = fixtures.find((f) => editable && f.roundId === editable.id && f.status === "upcoming");
  const defaultId = editable
    ? (next?.id ?? "round")
    : (live?.id ?? matches.at(-1)?.matchId ?? fixtures.findLast((f) => f.roundId)?.id);
  const id = choice ?? defaultId;
  const fixture = fixtures.find((f) => f.id === id);
  const snapshot = matches.find((m) => m.matchId === id);
  const roundId = snapshot?.roundId ?? fixture?.roundId ?? (id === "round" ? editable?.id : undefined);
  const round = overview.rounds.find((r) => r.id === roundId);
  const label = fixture
    ? fixtureTitle(fixture)
    : snapshot
      ? "Match " + snapshot.matchNumber
      : (round?.name ?? "Select match");
  const canEdit = !snapshot && round?.id === editable?.id && (!fixture || fixture.status === "upcoming");
  function choose(value: string) {
    setChoice(value);
    setPicker(false);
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
          <Text style={styles.kicker}>
            {fixture || snapshot
              ? "MATCH " + (fixture?.matchNumber ?? snapshot?.matchNumber)
              : "ROUND LINEUP"}
          </Text>
          <Text style={styles.matchTitle}>{label}</Text>
          {fixture ? (
            <Text style={styles.meta}>
              {new Date(fixture.date).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
                timeZone: timezone,
              })}{" "}
              · {fixture.status}
            </Text>
          ) : null}
        </View>
        <ChevronDown color={theme.colors.accent} />
      </Pressable>
      {round ? (
        <View style={styles.stack}>
          <Text style={shared.body}>
            {snapshot
              ? round.name + " · " + formatPoints(snapshot.points) + " match points"
              : canEdit
                ? round.name + " · Changes apply to every match in this round"
                : round.name + " · Match lineup"}
          </Text>
          <RoundGround
            key={(id ?? "") + round.id}
            overview={overview}
            roundId={round.id}
            snapshot={snapshot}
            focused={focused}
            canEdit={canEdit}
          />
        </View>
      ) : (
        <QueryState
          loading={schedule.isLoading}
          error={schedule.error}
          retry={() => void schedule.refetch()}
          empty={fixture ? "This match has no fantasy round." : "No fantasy lineup is available yet."}
        />
      )}
      <BottomSheet open={picker} onClose={() => setPicker(false)} title="Switch match">
        {editable ? (
          <ActionButton variant="secondary" onPress={() => choose("round")}>
            {editable.name + " · Manage lineup"}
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
            <ActionButton key={m.matchId} variant="secondary" onPress={() => choose(m.matchId)}>
              {"Match " + m.matchNumber + " · " + formatPoints(m.points) + " pts"}
            </ActionButton>
          ))}
        {schedule.error || !fixtures.length ? (
          <QueryState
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

function RoundGround({
  overview,
  roundId,
  snapshot,
  focused,
  canEdit,
}: {
  overview: FantasyOverview;
  roundId: string;
  snapshot?: FantasyMatchPoints;
  focused: boolean;
  canEdit: boolean;
}) {
  const entry = useFantasyEntry(overview.tournamentId, roundId, focused && overview.hasEntry);
  const save = useSaveFantasySquad(overview.tournamentId);
  const [selection, select] = useState<{ id: string; version?: number }>();
  const [swapping, setSwapping] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const squad = entry.data;
  const deadline = squad?.roundDeadline;
  const [expired, setExpired] = useState<string>();
  useEffect(() => {
    if (!focused || !deadline || !canEdit) return;
    const locksAt = Date.parse(deadline);
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      const remaining = locksAt - Date.now();
      if (remaining <= 0) setExpired(deadline);
      else timer = setTimeout(check, Math.min(remaining, 86_400_000));
    }
    timer = setTimeout(check, 0);
    return () => clearTimeout(timer);
  }, [canEdit, deadline, focused]);
  const editable = canEdit && squad && !squad.isLocked && expired !== deadline;
  const players: GroundPlayer[] = snapshot
    ? snapshot.picks.map((p) => {
        const info = squad?.picks.find((s) => s.tournamentPlayerId === p.tournamentPlayerId);
        return { ...info, ...p, points: p.effectivePoints };
      })
    : (squad?.picks ?? []);
  const player = players.find((p) => p.tournamentPlayerId === selection?.id);
  const saved = squad?.picks.find((p) => p.tournamentPlayerId === selection?.id);
  function close() {
    select(undefined);
    setSwapping(false);
  }
  async function apply(change: Parameters<typeof changeLineup>[2]) {
    if (!editable || !squad || !saved || busy.current) return;
    if (squad.version !== selection?.version) {
      close();
      setError("The lineup changed. Review it and select the player again.");
      return;
    }
    busy.current = true;
    try {
      await save.mutateAsync({
        roundId,
        expectedVersion: squad.version,
        picks: changeLineup(squad.picks, saved, change),
      });
      setError("");
      close();
    } catch (cause) {
      await entry.refetch();
      close();
      setError(
        cause instanceof Error ? cause.message : "Could not save the lineup. Review it before trying again.",
      );
    } finally {
      busy.current = false;
    }
  }
  if (!snapshot && !squad) {
    if (!overview.hasEntry && canEdit)
      return (
        <ActionButton
          onPress={() => router.push({ pathname: "/squad", params: { tournamentId: overview.tournamentId } })}
        >
          Build your squad
        </ActionButton>
      );
    return (
      <QueryState
        loading={overview.hasEntry && entry.isLoading}
        error={isNotFound(entry.error) ? null : entry.error}
        empty="You had no saved squad for this round."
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
          select({ id: p.tournamentPlayerId, version: squad?.version });
          setSwapping(false);
        }}
      />
      {editable ? (
        <Text style={styles.meta}>
          {squad.transfersRemaining} tournament transfers left · Lineup changes are free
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
              player.isCaptain ? "Captain" : player.isViceCaptain ? "Vice-captain" : "",
              player.points === undefined ? "" : formatPoints(player.points) + " match points",
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        ) : null}
        {player && editable && saved ? (
          swapping ? (
            <>
              <Text style={shared.body}>
                Swap with {player.playerName}. The incoming starter takes the outgoing player’s captaincy, if
                any.
              </Text>
              {squad.picks
                .filter((p) => p.isStarting !== saved.isStarting)
                .map((p: SquadPick) => (
                  <ActionButton
                    key={p.tournamentPlayerId}
                    variant="secondary"
                    disabled={save.isPending}
                    onPress={() => void apply({ kind: "substitute", partner: p })}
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
                      (player.isCaptain && !squad.picks.some((p) => p.isViceCaptain))
                    }
                    onPress={() => void apply({ kind: "vice" })}
                  >
                    Make vice-captain
                  </ActionButton>
                </>
              ) : null}
              {squad.picks.some((p) => p.isStarting !== saved.isStarting) ? (
                <ActionButton variant="secondary" disabled={save.isPending} onPress={() => setSwapping(true)}>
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
  kicker: { fontFamily: fonts.label, color: colors.accent, fontSize: 11, letterSpacing: 1.2 },
  matchTitle: { fontFamily: fonts.display, color: colors.text, fontSize: 29 },
  meta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14 },
  option: { gap: 4, padding: 12, borderRadius: 10, backgroundColor: colors.surface },
  selected: { borderLeftWidth: 4, borderColor: colors.accent },
  error: { color: colors.warning, fontFamily: fonts.label },
});
