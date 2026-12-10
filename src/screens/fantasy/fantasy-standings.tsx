import { ChevronDown, ChevronUp, Minus, Shield } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { formatPoints } from "@/features/fantasy/format";
import type {
  FantasyStandingRow,
  FantasyStandingsPage,
} from "@/features/fantasy/types";

import { FantasyQueryState } from "./fantasy-query-state";

type Props = {
  pages?: FantasyStandingsPage[];
  loading: boolean;
  paused: boolean;
  error: Error | null;
  hasMore: boolean;
  loadingMore: boolean;
  onMore: () => void;
  onRefresh: () => void;
};

export function FantasyStandings({
  pages,
  loading,
  paused,
  error,
  hasMore,
  loadingMore,
  onMore,
  onRefresh,
}: Props) {
  const first = pages?.[0];
  const mine = first?.myStanding;
  const matchNumber = first?.latestMatchNumber;
  const rows = new Map<string, FantasyStandingRow>();
  for (const page of pages ?? []) {
    for (const row of page.data) {
      if (!rows.has(row.entryId)) rows.set(row.entryId, row);
    }
  }

  return (
    <View style={styles.stack}>
      {error || (!rows.size && !mine) ? (
        <FantasyQueryState
          label="Loading standings"
          loading={loading}
          paused={paused}
          error={error}
          empty="No entries in the standings yet."
          retry={onRefresh}
        />
      ) : null}
      {rows.size || mine ? (
        <View style={styles.table}>
          <View style={styles.tableMeta}>
            {first?.scoredAt ? (
              <Text style={styles.caption}>
                Updated{" "}
                {new Date(first.scoredAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </Text>
            ) : null}
            {first?.pointsPending ? (
              <Text style={styles.pending}>Scoring pending</Text>
            ) : null}
          </View>
          <View style={styles.columns}>
            <Text style={[styles.caption, styles.rankColumn]}>Pos</Text>
            <Text style={[styles.caption, styles.teamColumn]}>Team</Text>
            {matchNumber != null ? (
              <Text
                accessibilityLabel={`Match ${matchNumber} points`}
                style={[styles.caption, styles.matchColumn]}
              >
                M{matchNumber}
              </Text>
            ) : null}
            <Text style={[styles.caption, styles.totalColumn]}>Total</Text>
          </View>
          {mine && !rows.has(mine.entryId) ? (
            <StandingRow row={mine} own matchNumber={matchNumber} />
          ) : null}
          {Array.from(rows.values(), (row) => (
            <StandingRow
              key={row.entryId}
              row={row}
              own={row.entryId === mine?.entryId}
              matchNumber={matchNumber}
            />
          ))}
        </View>
      ) : null}
      {hasMore ? (
        <ActionButton
          variant="secondary"
          loading={loadingMore}
          onPress={onMore}
        >
          More standings
        </ActionButton>
      ) : null}
    </View>
  );
}

function StandingRow({
  row,
  own,
  matchNumber,
}: {
  row: FantasyStandingRow;
  own: boolean;
  matchNumber?: number | null;
}) {
  const points = formatPoints(row.totalPoints, 4);
  const movement =
    row.previousRank == null ? null : row.previousRank - row.rank;
  const RankIcon =
    movement == null
      ? null
      : movement > 0
        ? ChevronUp
        : movement < 0
          ? ChevronDown
          : Minus;
  const movementColor =
    RankIcon === ChevronUp
      ? colors.accent
      : RankIcon === ChevronDown
        ? colors.warning
        : colors.textMuted;
  const matchPoints = formatPoints(row.latestMatchPoints, 4);
  const movementLabel =
    movement == null
      ? null
      : movement === 0
        ? "unchanged"
        : `${movement > 0 ? "up" : "down"} ${Math.abs(movement)}`;
  const label = [
    `Position ${row.rank}`,
    movementLabel,
    row.entryName,
    row.username,
    matchNumber != null && row.latestMatchPoints != null
      ? `${matchPoints} points in match ${matchNumber}`
      : null,
    `${points} total points`,
    own ? "your entry" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.row, own && styles.ownRow]}
    >
      <View style={[styles.rankColumn, styles.rankCell]}>
        <Text style={[styles.rank, own && styles.ink]}>
          {row.rank.toLocaleString()}
        </Text>
        {RankIcon ? (
          <RankIcon size={14} color={own ? colors.ink : movementColor} />
        ) : null}
      </View>
      <View style={styles.crest}>
        <Shield size={17} color={colors.accent} />
      </View>
      <View style={styles.teamColumn}>
        <Text style={[styles.entry, own && styles.ink]}>{row.entryName}</Text>
        <Text style={[styles.caption, own && styles.ink]}>{row.username}</Text>
      </View>
      {matchNumber != null ? (
        <Text
          style={[styles.matchPoints, styles.matchColumn, own && styles.ink]}
        >
          {matchPoints}
        </Text>
      ) : null}
      <Text style={[styles.total, styles.totalColumn, own && styles.ink]}>
        {points}
      </Text>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  stack: { gap: 10 },
  table: {
    backgroundColor: colors.deep,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  tableMeta: { padding: 8, gap: 4 },
  columns: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  row: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  ownRow: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    borderTopWidth: 0,
  },
  rankColumn: { width: 52 },
  rankCell: { flexDirection: "row", alignItems: "center", gap: 2 },
  matchColumn: { minWidth: 46, textAlign: "right" },
  matchPoints: {
    fontFamily: fonts.label,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  teamColumn: { flex: 1, minWidth: 0 },
  totalColumn: { minWidth: 50, textAlign: "right" },
  crest: { padding: 7, borderRadius: 8, backgroundColor: colors.background },
  rank: { fontFamily: fonts.display, fontSize: 21, color: colors.text },
  entry: { fontFamily: fonts.label, fontSize: 16, color: colors.text },
  caption: { fontFamily: fonts.body, fontSize: 13, color: colors.textMuted },
  total: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  pending: { fontFamily: fonts.label, fontSize: 13, color: colors.warning },
  ink: { color: colors.ink },
});
