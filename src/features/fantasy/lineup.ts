import type { SquadPick, SquadPickInput } from "./types";

type Change = { kind: "captain" | "vice" } | { kind: "substitute"; partner: SquadPick };

// Leadership follows the starting slot when its occupant is substituted.
export function changeLineup(picks: SquadPick[], player: SquadPick, change: Change): SquadPickInput[] {
  return picks.map((pick) => {
    const selected = pick.tournamentPlayerId === player.tournamentPlayerId;
    let seat = pick;
    if (change.kind === "substitute") {
      if (selected) seat = change.partner;
      if (pick.tournamentPlayerId === change.partner.tournamentPlayerId) seat = player;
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
      tournamentPlayerId: pick.tournamentPlayerId,
      slot: seat.slot,
      isStarting: seat.isStarting,
      isCaptain,
      isViceCaptain,
    };
  });
}
