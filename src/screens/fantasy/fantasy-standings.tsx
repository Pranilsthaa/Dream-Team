import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { formatPoints } from "@/features/fantasy/format";
import type { FantasyStandingRow, FantasyStandingsPage } from "@/features/fantasy/types";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";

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

export function FantasyStandings({ pages, loading, paused, error, hasMore, loadingMore, onMore, onRefresh }: Props) {
  const mine = pages?.[0]?.myStanding;
  const entries = new Map<string, FantasyStandingRow>();
  for (const page of pages ?? []) {
    for (const row of page.data) {
      if (row.entryId !== mine?.entryId && !entries.has(row.entryId)) {
        entries.set(row.entryId, row);
      }
    }
  }
  return (
    <View style={styles.list}>
      {mine ? <StandingRow row={mine} pinned /> : null}
      {Array.from(entries.values(), (row) => <StandingRow key={row.entryId} row={row} />)}
      {error || (!mine && !entries.size) ? (
        <FantasyQueryState label="Loading standings" loading={loading} paused={paused} error={error} empty="No entries in the standings yet." retry={onRefresh} />
      ) : null}
      {hasMore ? (
        <ActionButton variant="secondary" loading={loadingMore} onPress={onMore}>More standings</ActionButton>
      ) : null}
    </View>
  );
}

function StandingRow({ row, pinned = false }: { row: FantasyStandingRow; pinned?: boolean }) {
  const points = formatPoints(row.totalPoints, 4);
  return (
    <View accessible accessibilityLabel={`Rank ${row.rank}, ${row.entryName}, ${points} points${pinned ? ", your entry" : ""}`}
      style={[styles.row, pinned && styles.pinned]}>
      <Text style={[styles.rank, pinned && styles.ink]}>#{row.rank}</Text>
      <View style={styles.name}>
        <Text style={[styles.entry, pinned && styles.ink]}>{row.entryName}</Text>
        <Text style={[styles.label, pinned && styles.ink]}>{pinned ? "Your entry" : row.username}</Text>
      </View>
      <Text style={[styles.points, pinned && styles.ink]}>{points} pts</Text>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12,
    padding: 12, borderRadius: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 2,
  },
  pinned: { backgroundColor: colors.accent, borderBottomWidth: 4, borderBottomColor: colors.accentShadow, marginBottom: 4 },
  rank: { minWidth: 38, fontFamily: fonts.display, fontSize: 22, color: colors.text },
  name: { flex: 1 },
  entry: { fontFamily: fonts.label, fontSize: 15, color: colors.text },
  label: { fontFamily: fonts.body, fontSize: 12, color: colors.textMuted },
  points: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  ink: { color: colors.ink },
});
