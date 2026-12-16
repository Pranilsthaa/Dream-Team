import type { SquadPick, SquadPickInput } from "./types";

export type LineupChange =
  { kind: "captain" | "vice" } | { kind: "substitute"; partner: SquadPick };

// Leadership follows the starting slot when its occupant is substituted.
export function changeLineup(
  picks: SquadPick[],
  player: SquadPick,
  change: LineupChange,
): SquadPick[] {
  return picks.map((pick) => {
    const selected = pick.tournamentPlayerId === player.tournamentPlayerId;
    let seat = pick;
    if (change.kind === "substitute") {
      if (selected) seat = change.partner;
      if (pick.tournamentPlayerId === change.partner.tournamentPlayerId)
        seat = player;
    }
    let { isCaptain, isViceCaptain } = seat;
    if (change.kind === "captain") {
      isCaptain = selected;
      if (player.isViceCaptain) isViceCaptain = pick.isCaptain;
    }
    if (change.kind === "vice") {
      isViceCaptain = selected;
      if (player.isCaptain) isCaptain = pick.isViceCaptain;
    }
    return {
      ...pick,
      slot: seat.slot,
      isStarting: seat.isStarting,
      isCaptain,
      isViceCaptain,
    };
  });
}

// Slots include bench order. Reversing every edit should clear the draft.
export function sameLineup(picks: SquadPick[], saved: SquadPick[]) {
  const bySlot = new Map(saved.map((pick) => [pick.slot, pick]));
  return (
    picks.length === saved.length &&
    picks.every((pick) => {
      const original = bySlot.get(pick.slot);
      return (
        original?.tournamentPlayerId === pick.tournamentPlayerId &&
        original.isStarting === pick.isStarting &&
        original.isCaptain === pick.isCaptain &&
        original.isViceCaptain === pick.isViceCaptain
      );
    })
  );
}

export function lineupInput(picks: SquadPick[]): SquadPickInput[] {
  return picks.map(
    ({ tournamentPlayerId, slot, isStarting, isCaptain, isViceCaptain }) => ({
      tournamentPlayerId,
      slot,
      isStarting,
      isCaptain,
      isViceCaptain,
    }),
  );
}
