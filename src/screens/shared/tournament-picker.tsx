import { Check, ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { QueryState } from "./query-state";
import { dashboardStyles as shared } from "./ui";

export function TournamentPicker() {
  const { tournament, tournaments, select, query } = useSpectatorTournament();
  const [open, setOpen] = useState(false);
  if (!tournament) return <QueryState loading={query.isLoading} error={query.error}
    empty={query.data ? "No published tournaments yet." : "Waiting for a connection."}
    retry={() => void query.refetch()} />;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Choose tournament, ${tournament.name}`}
      style={styles.row} onPress={() => setOpen(true)}>
      <Text style={[shared.cardTitle, styles.label]}>{tournament.name} · {tournament.season}</Text>
      <ChevronDown size={18} color={theme.colors.accent} />
    </Pressable>
    <BottomSheet open={open} onClose={() => setOpen(false)} title="Choose tournament">
      {tournaments.map((item) => <Pressable key={item.id} accessibilityRole="button"
        accessibilityState={{ selected: tournament.id === item.id }} style={styles.row}
        onPress={() => { select(item.id); setOpen(false); }}>
        <Text style={[shared.body, styles.label]}>{item.name} · {item.season} · {item.leagueName}</Text>
        {item.id === tournament.id && <Check size={18} color={theme.colors.accent} />}
      </Pressable>)}
      {query.error && <QueryState error={query.error} retry={() => void query.refetch()} />}
      {query.hasNextPage && <ActionButton variant="secondary" loading={query.isFetchingNextPage}
        onPress={() => void query.fetchNextPage()}>More tournaments</ActionButton>}
    </BottomSheet>
  </>;
}
const styles = StyleSheet.create({
  row: { minHeight: 48, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8 },
  label: { flex: 1 },
});
