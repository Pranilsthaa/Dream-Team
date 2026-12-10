import { countTransfers, toCents } from "@/features/fantasy/format";
import type { FantasyEntrySquad, FantasyOverview, FantasyPoolPlayer, SquadPickInput } from "@/features/fantasy/types";

export type SquadPlayer = {
  id: string;
  name: string;
  teamId: string;
  teamCode: string;
  role: string;
  price: string | null;
};

type Slot = { isStarting: boolean; player: SquadPlayer | null };

export type SquadDraft = {
  entryName: string;
  slots: Slot[];
  captainId: string | null;
  viceCaptainId: string | null;
};

type Rules = FantasyOverview["ruleSet"];

export function makeSquadDraft(rules: Rules, entry?: FantasyEntrySquad | null): SquadDraft {
  const bySlot = new Map(entry?.picks.map((pick) => [pick.slot, pick]));
  return {
    entryName: entry?.entryName ?? "",
    slots: Array.from({ length: rules.squadSize }, (_, index) => {
      const pick = bySlot.get(index + 1);
      return {
        isStarting: pick?.isStarting ?? index < rules.startingSize,
        player: pick ? {
          id: pick.tournamentPlayerId,
          name: pick.playerName,
          teamId: pick.teamId,
          teamCode: pick.teamCode,
          role: pick.role,
          price: pick.purchasePrice,
        } : null,
      };
    }),
    captainId: entry?.picks.find((pick) => pick.isCaptain)?.tournamentPlayerId ?? null,
    viceCaptainId: entry?.picks.find((pick) => pick.isViceCaptain)?.tournamentPlayerId ?? null,
  };
}

export function makePoolPick(player: FantasyPoolPlayer): SquadPlayer {
  return {
    id: player.registrationId,
    name: player.name,
    teamId: player.teamId,
    teamCode: player.teamCode,
    role: player.role,
    price: player.price,
  };
}

export function draftPicks({ slots, captainId, viceCaptainId }: SquadDraft): SquadPickInput[] {
  return slots.flatMap(({ player, isStarting }, index) => player ? [{
    tournamentPlayerId: player.id,
    slot: index + 1,
    isStarting,
    isCaptain: player.id === captainId,
    isViceCaptain: player.id === viceCaptainId,
  }] : []);
}

export function reviewSquad(draft: SquadDraft, rules: Rules, baseline?: FantasyEntrySquad | null) {
  const players = draft.slots.flatMap(({ player }) => player ? [player] : []);
  const starters = draft.slots.filter(({ player, isStarting }) => player && isStarting);
  const roleCounts = new Map<string, number>();
  const teamCounts = new Map<string, { code: string; count: number }>();
  let spent = 0;
  let missingPrices = false;
  for (const player of players) {
    roleCounts.set(player.role, (roleCounts.get(player.role) ?? 0) + 1);
    teamCounts.set(player.teamId, {
      code: player.teamCode,
      count: (teamCounts.get(player.teamId)?.count ?? 0) + 1,
    });
    const cents = toCents(player.price);
    spent += cents ?? 0;
    missingPrices ||= cents === null;
  }

  const budget = toCents(rules.budget);
  const remaining = budget === null ? null : budget - spent;
  const transfers = baseline ? countTransfers(baseline.picks.map((pick) => pick.tournamentPlayerId), draftPicks(draft)) : 0;
  const transfersRemaining = baseline?.transfersRemaining ?? rules.transferLimit;
  const errors: string[] = [];
  if (players.length !== rules.squadSize) errors.push(`Fill all ${rules.squadSize} squad slots.`);
  if (starters.length !== rules.startingSize) errors.push(`Select ${rules.startingSize} starters.`);
  if (!starters.some(({ player }) => player?.id === draft.captainId)) errors.push("Choose a captain from your starters.");
  if (remaining !== null && missingPrices) errors.push("Every player needs a price in this tournament.");
  if (remaining !== null && remaining < 0) errors.push("Your squad is over budget.");
  if (transfers > transfersRemaining) errors.push("Your changes exceed the remaining transfer allowance.");

  return { players, roleCounts, teamCounts, budget, spent, remaining, transfers, transfersRemaining, errors };
}
