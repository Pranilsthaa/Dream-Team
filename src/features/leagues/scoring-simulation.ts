import { apiClient } from "@/lib/api/client";
import type { Innings, ScoringAction, StaffScorecard } from "./scoring";

export type Simulation = {
  version: number;
  actions: Exclude<ScoringAction, { kind: "undo" }>[];
  innings: Innings[];
  deliveries: { innings: number; ball: string; runs: number; wicket: boolean }[];
};

const outcomes = [0, 0, 0, 1, 1, 1, 2, 3, 4, 4, 6];

export function simulateOvers(card: StaffScorecard, overs: number): Simulation {
  const innings = card.innings.map((entry) => ({ ...entry, usedBatters: [...entry.usedBatters] }));
  const actions: Exclude<ScoringAction, { kind: "undo" }>[] = [];
  const deliveries: Simulation["deliveries"] = [];
  const teams = [...new Set(card.players.map((player) => player.teamId))];
  const lineup = (teamId: string) => card.players.filter((player) => player.teamId === teamId);
  let current = innings.at(-1);

  while (deliveries.length < overs * 6) {
    if (!current || current.closed) {
      if (innings.length >= 2) break;
      const battingTeamId = current?.bowlingTeamId ?? teams[0];
      const bowlingTeamId = teams.find((id) => id !== battingTeamId);
      const [striker, nonStriker] = lineup(battingTeamId);
      if (!bowlingTeamId || !striker || !nonStriker) break;
      const target = current ? current.runs + 1 : null;
      current = {
        number: innings.length + 1,
        battingTeamId, bowlingTeamId, strikerId: striker.id, nonStrikerId: nonStriker.id,
        bowlerId: null, previousBowlerId: null, target, runs: 0, wickets: 0, extras: 0,
        legalBalls: 0, closed: false, freeHit: false, usedBatters: [striker.id, nonStriker.id], balls: [],
      };
      innings.push(current);
      actions.push({ kind: "innings", teamId: battingTeamId, strikerId: striker.id, nonStrikerId: nonStriker.id });
    }

    const batters = lineup(current.battingTeamId);
    if (!current.strikerId || !current.nonStrikerId) {
      const used = current.usedBatters;
      const batter = batters.find((player) => !used.includes(player.id));
      if (!batter) break;
      actions.push({ kind: "batter", playerId: batter.id });
      current.usedBatters.push(batter.id);
      if (!current.strikerId) current.strikerId = batter.id;
      else current.nonStrikerId = batter.id;
    }

    if (!current.bowlerId) {
      const previousBowlerId = current.previousBowlerId;
      const bowlers = lineup(current.bowlingTeamId).filter((player) => player.id !== previousBowlerId);
      const bowler = bowlers[Math.floor(Math.random() * bowlers.length)];
      if (!bowler) break;
      actions.push({ kind: "bowler", playerId: bowler.id });
      current.bowlerId = bowler.id;
    }

    const wicket = !current.freeHit && Math.random() < 0.045;
    const runs = wicket ? 0 : outcomes[Math.floor(Math.random() * outcomes.length)];
    actions.push({
      kind: "deliveries",
      delivery: {
        batRuns: runs,
        ...(runs === 4 || runs === 6 ? { boundary: runs } : {}),
        ...(wicket ? { dismissal: "bowled", dismissedPlayerId: current.strikerId } : {}),
      },
    });
    deliveries.push({
      innings: current.number,
      ball: `${Math.floor(current.legalBalls / 6)}.${current.legalBalls % 6 + 1}`,
      runs,
      wicket,
    });

    current.freeHit = false;
    current.runs += runs;
    if (wicket) {
      current.wickets += 1;
      current.strikerId = null;
    }
    if (runs % 2) swapStrike(current);
    current.legalBalls += 1;
    if (current.legalBalls % 6 === 0) {
      swapStrike(current);
      current.previousBowlerId = current.bowlerId;
      current.bowlerId = null;
    }
    current.closed =
      current.legalBalls === card.overs * 6 ||
      current.wickets === batters.length - 1 ||
      (current.target !== null && current.runs >= current.target);
  }

  return { version: card.version, actions, innings, deliveries };
}

function swapStrike(innings: Innings) {
  [innings.strikerId, innings.nonStrikerId] = [innings.nonStrikerId, innings.strikerId];
}

export async function saveSimulation(path: string, simulation: Simulation) {
  const actions = simulation.actions.map((action) =>
    action.kind === "deliveries" ? { kind: "ball", ...action.delivery } : action,
  );
  const { data } = await apiClient.post<{ version: number }>(`${path}/actions/bulk`, {
    version: simulation.version,
    actions,
  });
  return data.version;
}
