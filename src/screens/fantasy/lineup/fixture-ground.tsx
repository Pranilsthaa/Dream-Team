import { router } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { formatPoints, isNotFound } from "@/features/fantasy/format";
import type { useFantasyEntry } from "@/features/fantasy/hooks";
import type { LineupChange } from "@/features/fantasy/lineup";
import type {
  FantasyMatchPoints,
  FantasyOverview,
  SquadPick,
} from "@/features/fantasy/types";
import type { Fixture } from "@/features/leagues/schedule";
import { toast } from "@/lib/sonner";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";

import {
  CricketGround,
  LineupPlaceholder,
  PlayerIdentity,
  type GroundPlayer,
} from "../cricket-ground";
import { fixtureOpponent } from "../editable-fixture";

export function FixtureGround({
  overview,
  matchId,
  snapshot,
  entry,
  canEdit,
  draft,
  saving = false,
  onChange,
  loadingMatch = false,
  onSelectPlayer,
  showSwapTargets,
  fixture,
}: {
  overview: FantasyOverview;
  matchId?: string;
  snapshot?: FantasyMatchPoints;
  entry: ReturnType<typeof useFantasyEntry>;
  canEdit: boolean;
  draft?: SquadPick[];
  saving?: boolean;
  onChange?: (player: SquadPick, change: LineupChange) => void;
  loadingMatch?: boolean;
  onSelectPlayer?: () => void;
  showSwapTargets?: (fromStarter: boolean) => void;
  fixture?: Fixture;
}) {
  const [selected, select] = useState<{
    draft?: SquadPick[];
    id: string;
    version?: number;
    swapping?: boolean;
  }>();
  // Discarding a batch also ends any substitution still being picked.
  const selection = selected?.draft === draft ? selected : undefined;
  const squad = entry.data;
  const picks = draft ?? squad?.picks ?? [];
  const editable =
    canEdit && squad && !squad.isLocked && squad.matchId === matchId;
  const scores = new Map(
    snapshot?.picks.map((pick) => [
      pick.tournamentPlayerId,
      pick.effectivePoints,
    ]),
  );
  const players: GroundPlayer[] = picks.map((pick) => ({
    ...pick,
    points: scores.get(pick.tournamentPlayerId),
    opponent: fixture
      ? (fixtureOpponent(fixture, pick.teamId) ?? null)
      : undefined,
  }));
  const player = players.find((p) => p.tournamentPlayerId === selection?.id);
  const selectedPick = picks.find(
    (p) => p.tournamentPlayerId === selection?.id,
  );
  const swapSource = selection?.swapping && editable ? selectedPick : undefined;
  function close() {
    select(undefined);
  }

  useEffect(() => {
    if (!swapSource) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        close();
        return true;
      },
    );
    return () => subscription.remove();
  }, [swapSource]);

  function selectPlayer(p: GroundPlayer) {
    if (saving) return;
    if (swapSource) {
      if (p.tournamentPlayerId === swapSource.tournamentPlayerId) {
        close();
        return;
      }
      const partner = picks.find(
        (pick) => pick.tournamentPlayerId === p.tournamentPlayerId,
      );
      if (partner && partner.isStarting !== swapSource.isStarting) {
        apply({ kind: "substitute", partner });
      }
      return;
    }
    onSelectPlayer?.();
    select({ id: p.tournamentPlayerId, version: squad?.version, draft });
  }

  function apply(change: LineupChange) {
    if (!matchId || !editable || !selectedPick || saving) return;
    close();
    if (squad.version !== selection?.version) {
      toast.error("The lineup changed. Review it and select the player again.");
      return;
    }
    onChange?.(selectedPick, change);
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
      {editable ? (
        <Text style={styles.hint}>
          {swapSource
            ? "Tap a highlighted player. Captaincy stays with the starting spot."
            : draft
              ? "Unsaved changes. Keep editing or tap ✓ to save."
              : "Tap a player to swap or change captaincy."}
        </Text>
      ) : null}
      <View
        pointerEvents={loadingMatch ? "none" : "auto"}
        accessibilityElementsHidden={loadingMatch}
        importantForAccessibility={
          loadingMatch ? "no-hide-descendants" : "auto"
        }
      >
        <CricketGround
          animateSwaps={canEdit}
          players={players}
          onSelect={selectPlayer}
          swap={
            swapSource
              ? {
                  source: swapSource,
                  saving,
                  cancel: close,
                  showTargets: showSwapTargets,
                }
              : undefined
          }
        />
      </View>
      <BottomSheet
        open={Boolean(player) && !selection?.swapping && !loadingMatch}
        onClose={close}
        title="Player details"
      >
        {player ? (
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
                ? player.opponent
                  ? `vs ${player.opponent}`
                  : ""
                : formatPoints(player.points) + " match points",
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        ) : null}
        {player && editable && selectedPick && selection ? (
          <>
            {player.isStarting ? (
              <>
                <ActionButton
                  disabled={saving || player.isCaptain}
                  onPress={() => apply({ kind: "captain" })}
                >
                  Make captain
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  disabled={
                    saving ||
                    player.isViceCaptain ||
                    (player.isCaptain && !picks.some((p) => p.isViceCaptain))
                  }
                  onPress={() => apply({ kind: "vice" })}
                >
                  Make vice-captain
                </ActionButton>
              </>
            ) : null}
            {picks.some((p) => p.isStarting !== selectedPick.isStarting) ? (
              <ActionButton
                variant="secondary"
                disabled={saving}
                onPress={() => {
                  select({ ...selection, swapping: true });
                }}
              >
                Substitute
              </ActionButton>
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  hint: {
    color: theme.colors.textMuted,
    fontFamily: theme.fonts.body,
    fontSize: 13,
  },
});
