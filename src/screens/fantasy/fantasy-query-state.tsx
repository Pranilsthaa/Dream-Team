import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";

import { theme } from "@/constants/theme";
import { QueryState } from "@/screens/shared/query-state";

type Props = ComponentProps<typeof QueryState> & {
  label: string;
  paused?: boolean;
  layout?: "summary" | "rows";
};

export function FantasyQueryState({ label, layout = "rows", loading, paused, ...state }: Props) {
  if (paused && !state.error) return <QueryState empty="Waiting for a connection." />;
  if (!loading) return <QueryState {...state} />;

  return (
    <View accessible accessibilityRole="progressbar" accessibilityState={{ busy: true }}
      accessibilityLabel={label} style={styles.stack}>
      {layout === "summary" ? (
        <View style={styles.hero}>
          <View style={styles.title} />
          <View style={styles.stats}>
            <View style={styles.metric} /><View style={styles.metric} /><View style={styles.metric} />
          </View>
          <View style={styles.button} />
        </View>
      ) : null}
      {[0, 1, 2].map((row) => (
        <View key={row} style={styles.row}>
          <View style={styles.avatar} />
          <View style={styles.lines}><View style={styles.title} /><View style={styles.detail} /></View>
        </View>
      ))}
    </View>
  );
}

const fill = { backgroundColor: theme.colors.pitchAlternate, borderRadius: 6 };
const styles = StyleSheet.create({
  stack: { gap: 8 },
  hero: { backgroundColor: theme.colors.surface, borderRadius: 18, padding: 18, gap: 20 },
  stats: { flexDirection: "row", gap: 12 },
  metric: { ...fill, height: 54, flex: 1 },
  button: { ...fill, height: 44 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.colors.surface, padding: 12, borderRadius: 12 },
  avatar: { ...fill, width: 32, height: 32 },
  lines: { flex: 1, gap: 6 },
  title: { ...fill, width: "58%", height: 14 },
  detail: { ...fill, width: "34%", height: 10 },
});
