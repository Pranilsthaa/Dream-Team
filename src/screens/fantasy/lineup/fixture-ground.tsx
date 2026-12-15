import { router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { formatPoints, isConflict, isNotFound } from "@/features/fantasy/format";
import { type useFantasyEntry, useSaveFantasySquad } from "@/features/fantasy/hooks";
import { changeLineup } from "@/features/fantasy/lineup";
import type { FantasyMatchPoints, FantasyOverview } from "@/features/fantasy/types";
import type { Fixture } from "@/features/leagues/schedule";
import { toast } from "@/lib/sonner";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";

import { CricketGround, LineupPlaceholder, PlayerIdentity, type GroundPlayer } from "../cricket-ground";
import { fixtureOpponent } from "../editable-fixture";

export function FixtureGround({
  overview,
  matchId,
  snapshot,
  entry,
  canEdit,
  loadingMatch = false,
  onSelectPlayer,
  fixture,
}: {
  overview: FantasyOverview;
  matchId?: string;
  snapshot?: FantasyMatchPoints;
  entry: ReturnType<typeof useFantasyEntry>;
  canEdit: boolean;
  loadingMatch?: boolean;
  onSelectPlayer?: () => void;
  fixture?: Fixture;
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
    opponent: fixture ? (fixtureOpponent(fixture, pick.teamId) ?? null) : undefined,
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
      toast.success(
        change.kind === "substitute"
          ? "Substitution saved."
          : `${saved.playerName} is now ${change.kind === "captain" ? "captain" : "vice-captain"}.`,
        { id: "lineup-saved" },
      );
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
    if (loadingMatch) return null;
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
      <View
        pointerEvents={loadingMatch ? "none" : "auto"}
        accessibilityElementsHidden={loadingMatch}
        importantForAccessibility={loadingMatch ? "no-hide-descendants" : "auto"}
      >
        <CricketGround
          players={players}
          onSelect={(p) => {
            if (busy.current) return;
            onSelectPlayer?.();
            select({ id: p.tournamentPlayerId, version: squad?.version });
            setSwapping(false);
          }}
        />
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <BottomSheet
        open={Boolean(player) && !loadingMatch}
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
                ? player.opponent ? `vs ${player.opponent}` : ""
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
                .map((p) => (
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

const styles = StyleSheet.create({
  stack: { gap: 8 },
  error: { color: theme.colors.warning, fontFamily: theme.fonts.label },
});
