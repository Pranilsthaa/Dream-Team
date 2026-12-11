import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";
import {
  dismissals,
  extras,
  oversLabel,
  type Innings,
  type PlayerStats,
  type ScorecardData,
} from "@/features/leagues/scoring";

const { colors, fonts, radius, space } = theme;
const battingColumns = ["R", "B", "4s", "6s", "SR"];
const bowlingColumns = ["O", "M", "R", "W", "ECO"];
const fieldingColumns = ["Catches", "Stumpings", "Run-outs"];

export function ScorecardDetails({
  card,
  defaultInnings = "last",
  finished = Boolean(card.official) || card.status === "cancelled",
  showFielding = false,
  deliveryLimit = 6,
}: {
  card: ScorecardData;
  defaultInnings?: "first" | "last";
  finished?: boolean;
  showFielding?: boolean;
  deliveryLimit?: number;
}) {
  const [selected, select] = useState<number>();
  const innings =
    card.innings.find((item) => item.number === selected) ??
    (defaultInnings === "first" ? card.innings[0] : card.innings.at(-1));
  if (!innings) return null;

  const teams = [card.team1, card.team2];
  const battingTeam = teams.find((team) => team.id === innings.battingTeamId);
  return (
    <>
      <View accessibilityRole="tablist" style={styles.inningsTabs}>
        {card.innings.map((item) => {
          const team = teams.find(({ id }) => id === item.battingTeamId);
          const active = item.number === innings.number;
          return (
            <Pressable
              key={item.number}
              accessibilityRole="tab"
              accessibilityLabel={`${team?.name ?? "Batting team"}, innings ${item.number}`}
              accessibilityState={{ selected: active }}
              onPress={() => select(item.number)}
              style={[styles.inningsTab, active && styles.activeTab]}
            >
              <Text style={[styles.tabLabel, active && styles.activeTabText]}>
                <Text style={[styles.tabCode, active && styles.activeTabText]}>
                  {team?.code || team?.name || "Team"}
                </Text>
                {"  "}
                {item.number === 1
                  ? "1st innings"
                  : item.number === 2
                    ? "2nd innings"
                    : `Innings ${item.number}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <InningsScorecard
        innings={innings}
        finished={finished}
        teamName={battingTeam?.name ?? "Batting team"}
        players={card.players}
        showFielding={showFielding}
        deliveryLimit={deliveryLimit}
      />
    </>
  );
}

function InningsScorecard({
  innings,
  finished,
  teamName,
  players,
  showFielding,
  deliveryLimit,
}: {
  innings: Innings;
  finished: boolean;
  teamName: string;
  players: PlayerStats[];
  showFielding: boolean;
  deliveryLimit: number;
}) {
  const playersById = new Map(players.map((player) => [player.id, player]));
  const playerName = (id: string) => playersById.get(id)?.name ?? "Player";
  const wickets = new Map<string, Innings["balls"][number]>();
  const bowlerIds = new Set<string>();
  for (const ball of innings.balls) {
    bowlerIds.add(ball.bowlerId);
    if (ball.dismissal && ball.dismissedPlayerId) {
      wickets.set(ball.dismissedPlayerId, ball);
    }
  }
  const usedBatters = new Set(innings.usedBatters);
  const unusedBatters = players.filter(
    (player) =>
      player.teamId === innings.battingTeamId && !usedBatters.has(player.id),
  );
  const fielders = showFielding
    ? players.filter(
        (player) =>
          player.teamId === innings.bowlingTeamId &&
          (player.catches > 0 || player.stumpings > 0 || player.run_outs > 0),
      )
    : [];
  const score = `${innings.runs}/${innings.wickets}`;
  const overs = oversLabel(innings.legalBalls);
  const breakdown = extrasBreakdown(innings);
  const closed = innings.closed || finished;

  return (
    <>
      <View style={styles.panel}>
        <View style={styles.inningsScore}>
          <Text accessibilityRole="header" style={styles.scoreTeam}>
            {teamName}
          </Text>
          <Text style={styles.score} maxFontSizeMultiplier={1.4}>
            {score}
            <Text style={styles.overs}>
              {"  "}
              {overs} ov
            </Text>
          </Text>
        </View>
        <TableHeader title="Batter" columns={battingColumns} />
        {innings.usedBatters.map((id) => {
          const player = playersById.get(id);
          if (!player) return null;
          const wicket = wickets.get(id);
          const isBatting =
            !closed &&
            (innings.strikerId === id || innings.nonStrikerId === id);
          return (
            <PlayerRow
              key={id}
              name={player.name}
              detail={
                wicket
                  ? dismissalLabel(wicket, playerName)
                  : isBatting
                    ? "Batting"
                    : "Not out"
              }
              playing={isBatting}
              values={[
                player.runs,
                player.balls_faced,
                player.fours,
                player.sixes,
                rate(player.runs * 100, player.balls_faced),
              ]}
              highlight={0}
            />
          );
        })}
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Extras</Text>
          <View style={styles.summaryValues}>
            <Text style={styles.summaryValue}>{innings.extras}</Text>
            {breakdown ? <Text style={styles.subtle}>{breakdown}</Text> : null}
          </View>
        </View>
        <View style={[styles.summaryRow, styles.total]}>
          <Text style={styles.summaryLabel}>Total</Text>
          <View style={styles.summaryValues}>
            <Text style={styles.summaryValue}>{score}</Text>
            <Text style={styles.subtle}>
              {overs} ov · RR {rate(innings.runs * 6, innings.legalBalls)}
            </Text>
            {innings.target !== null ? (
              <Text style={styles.subtle}>· Target {innings.target}</Text>
            ) : null}
          </View>
        </View>
        {unusedBatters.length ? (
          <View style={styles.textRow}>
            <Text style={styles.summaryLabel}>
              {closed ? "Did not bat" : "Yet to bat"}
            </Text>
            <Text style={styles.subtle}>
              {unusedBatters.map(({ name }) => name).join(", ")}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.panel}>
        <TableHeader title="Bowler" columns={bowlingColumns} />
        {bowlerIds.size ? (
          Array.from(bowlerIds, (id) => {
            const player = playersById.get(id);
            if (!player) return null;
            return (
              <PlayerRow
                key={id}
                name={player.name}
                values={[
                  oversLabel(player.balls_bowled),
                  player.maidens ?? "—",
                  player.runs_conceded,
                  player.wickets,
                  rate(player.runs_conceded * 6, player.balls_bowled),
                ]}
                highlight={3}
              />
            );
          })
        ) : (
          <Text style={[styles.subtle, styles.textRow]}>
            Awaiting first ball.
          </Text>
        )}
      </View>

      {fielders.length ? (
        <View style={styles.panel}>
          <TableHeader title="Fielder" columns={fieldingColumns} />
          {fielders.map((player) => (
            <PlayerRow
              key={player.id}
              name={player.name}
              values={[player.catches, player.stumpings, player.run_outs]}
            />
          ))}
        </View>
      ) : null}

      {innings.balls.length ? (
        <View style={styles.panel}>
          <Text
            accessibilityRole="header"
            style={[styles.columnHeading, styles.tableHeader, styles.textRow]}
          >
            Recent deliveries
          </Text>
          {innings.balls
            .slice(-deliveryLimit)
            .reverse()
            .map((ball) => (
              <View key={ball.sequence} style={styles.delivery}>
                <Text style={styles.deliveryOver}>
                  {ball.over}.{ball.ballInOver}
                </Text>
                <Text style={[styles.subtle, styles.player]}>
                  {playerName(ball.bowlerId)} to {playerName(ball.strikerId)}
                  {" · "}
                  {ball.runs} {ball.runs === 1 ? "run" : "runs"}
                  {ball.extra
                    ? ` · ${extras.find(({ id }) => id === ball.extra)?.name}`
                    : ""}
                  {ball.dismissal
                    ? ` · ${ball.dismissedPlayerId && ball.dismissedPlayerId !== ball.strikerId ? `${playerName(ball.dismissedPlayerId)} · ` : ""}${dismissals.find(({ id }) => id === ball.dismissal)?.name}`
                    : ""}
                </Text>
              </View>
            ))}
        </View>
      ) : null}
    </>
  );
}

function TableHeader({ title, columns }: { title: string; columns: string[] }) {
  return (
    <View style={[styles.tableRow, styles.tableHeader]}>
      <Text
        accessibilityRole="header"
        style={[styles.player, styles.columnHeading]}
      >
        {title}
      </Text>
      {columns.map((column, index) => (
        <Text
          key={column}
          maxFontSizeMultiplier={1.4}
          style={[
            styles.metric,
            index === columns.length - 1 && styles.rate,
            columns.length === 3 && styles.fieldingMetric,
            styles.columnHeading,
          ]}
        >
          {column}
        </Text>
      ))}
    </View>
  );
}

function PlayerRow({
  name,
  detail,
  playing,
  values,
  highlight,
}: {
  name: string;
  detail?: string;
  playing?: boolean;
  values: (string | number)[];
  highlight?: number;
}) {
  return (
    <View style={[styles.tableRow, styles.divider]}>
      <View style={styles.player}>
        <Text style={styles.playerName}>{name}</Text>
        {detail ? (
          <Text style={[styles.subtle, playing && styles.matchStatus]}>
            {detail}
          </Text>
        ) : null}
      </View>
      {values.map((value, index) => (
        <Text
          key={index}
          maxFontSizeMultiplier={1.4}
          style={[
            styles.metric,
            index === values.length - 1 && styles.rate,
            values.length === 3 && styles.fieldingMetric,
            index === highlight && styles.highlight,
          ]}
        >
          {value}
        </Text>
      ))}
    </View>
  );
}

function rate(numerator: number, denominator: number) {
  return denominator ? (numerator / denominator).toFixed(2) : "—";
}

function dismissalLabel(
  ball: Innings["balls"][number],
  playerName: (id: string) => string,
) {
  const bowler = playerName(ball.bowlerId);
  const fielders = ball.fielderIds?.map(playerName).join(" / ");
  switch (ball.dismissal) {
    case "bowled":
      return `b ${bowler}`;
    case "caught":
      if (ball.fielderIds?.[0] === ball.bowlerId) return `c & b ${bowler}`;
      return fielders ? `c ${fielders} b ${bowler}` : `Caught b ${bowler}`;
    case "stumped":
      return fielders ? `st ${fielders} b ${bowler}` : `Stumped b ${bowler}`;
    case "lbw":
      return `lbw b ${bowler}`;
    case "hit_wicket":
      return `Hit wicket b ${bowler}`;
    case "run_out":
      return fielders ? `Run out (${fielders})` : "Run out";
    default:
      return dismissals.find(({ id }) => id === ball.dismissal)?.name ?? "Out";
  }
}

function extrasBreakdown(innings: Innings) {
  const totals = { b: 0, lb: 0, w: 0, nb: 0 };
  for (const ball of innings.balls) {
    const extraRuns = ball.extraRuns ?? 0;
    switch (ball.extra) {
      case "wide":
        totals.w += 1 + extraRuns;
        break;
      case "no_ball":
        totals.nb++;
        break;
      case "bye":
        totals.b += extraRuns;
        break;
      case "leg_bye":
        totals.lb += extraRuns;
        break;
      case "no_ball_bye":
        totals.nb++;
        totals.b += extraRuns;
        break;
      case "no_ball_leg_bye":
        totals.nb++;
        totals.lb += extraRuns;
        break;
    }
  }
  const entries = Object.entries(totals);
  if (
    !innings.extras ||
    entries.reduce((sum, [, value]) => sum + value, 0) !== innings.extras
  )
    return undefined;
  return entries
    .filter(([, value]) => value > 0)
    .map(([label, value]) => `${value} ${label}`)
    .join(" · ");
}

const styles = StyleSheet.create({
  matchStatus: { color: colors.accent, fontFamily: fonts.label, fontSize: 13 },
  inningsTabs: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  inningsTab: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
    backgroundColor: colors.deep,
  },
  activeTab: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabCode: { color: colors.text, fontFamily: fonts.label, fontSize: 14 },
  tabLabel: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  activeTabText: { color: colors.ink },
  panel: {
    backgroundColor: colors.deep,
    borderWidth: 1,
    borderColor: colors.secondary,
    borderRadius: radius.panel,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  inningsScore: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    backgroundColor: colors.accent,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  scoreTeam: {
    flex: 1,
    fontFamily: fonts.label,
    fontSize: 17,
    color: colors.ink,
  },
  score: {
    fontFamily: fonts.display,
    fontSize: 29,
    color: colors.ink,
    textAlign: "right",
    flexShrink: 1,
  },
  overs: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: 9,
  },
  tableHeader: { backgroundColor: colors.secondary },
  columnHeading: { color: colors.text, fontFamily: fonts.label, fontSize: 12 },
  player: { flex: 4.8, gap: 2, paddingRight: space.xs },
  playerName: { color: colors.text, fontFamily: fonts.label, fontSize: 15 },
  subtle: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  metric: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  rate: { flex: 1.65, textAlign: "right" },
  fieldingMetric: { flex: 2 },
  highlight: { color: colors.accent, fontFamily: fonts.label },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.secondary,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  summaryLabel: { color: colors.text, fontFamily: fonts.label, fontSize: 14 },
  summaryValues: {
    flexShrink: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "baseline",
    gap: space.xs,
  },
  summaryValue: { color: colors.text, fontFamily: fonts.label, fontSize: 15 },
  total: { backgroundColor: colors.surface },
  textRow: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.xs,
  },
  delivery: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.secondary,
  },
  deliveryOver: {
    minWidth: 28,
    color: colors.accent,
    fontFamily: fonts.label,
    fontSize: 13,
  },
});
