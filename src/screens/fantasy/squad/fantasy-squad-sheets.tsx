import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { formatMoney } from "@/features/fantasy/format";
import { useFantasyPool, useFantasyTransfers } from "@/features/fantasy/hooks";
import type { CricketRole, FantasyPoolPlayer, FantasyPoolTeam } from "@/features/fantasy/types";
import { cricketRoles } from "@/features/leagues/match-setup";
import { AuthField } from "@/screens/auth/auth-field";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { Card, LeagueChips, dashboardStyles as shared } from "@/screens/shared/ui";

type Filters = { search: string; teamId: string; role: CricketRole | "all" };

export function squadRoleLabel(role: string) {
  return cricketRoles.find(({ id }) => id === role)?.name ?? role;
}

const roles: { id: Filters["role"]; name: string }[] = [
  { id: "all", name: "All roles" },
  ...cricketRoles.map(({ id, name }) => ({ id: id as CricketRole, name })),
];

export function FantasyPoolPicker({
  tournamentId,
  teams,
  pickedIds,
  onPick,
  budgeted,
}: {
  tournamentId: string;
  teams: FantasyPoolTeam[];
  pickedIds: ReadonlySet<string>;
  onPick: (player: FantasyPoolPlayer) => void;
  budgeted: boolean;
}) {
  const form = useForm<Filters>({ defaultValues: { search: "", teamId: "all", role: "all" } });
  const [search, teamId, role] = useWatch({
    control: form.control,
    name: ["search", "teamId", "role"],
  });
  const searchText = search.trim();
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  const pool = useFantasyPool(tournamentId, {
    teamId: teamId === "all" ? undefined : teamId,
    role: role === "all" ? undefined : role,
    search: debouncedSearch || undefined,
  });
  const deduped = new Map(
    pool.data?.pages.flatMap(({ data }) => data.map((player) => [player.registrationId, player] as const)),
  );
  const searching = searchText !== debouncedSearch;

  const filtered = Boolean(searchText || teamId !== "all" || role !== "all");

  return (
    <View style={styles.stack}>
      <AuthField control={form.control} name="search" label="Search players" placeholder="Start typing a name"
        autoCapitalize="none" autoCorrect={false} maxLength={50} returnKeyType="search" />
      {teams.length ? (
        <Controller control={form.control} name="teamId" render={({ field }) => (
          <LeagueChips selected={field.value} onSelect={field.onChange}
            items={[{ id: "all", name: "All teams" }, ...teams]} />
        )} />
      ) : null}
      <Controller control={form.control} name="role" render={({ field }) => (
        <LeagueChips selected={field.value} onSelect={field.onChange} items={roles} />
      )} />
      {searching || pool.error || !deduped.size ? (
        <FantasyQueryState label="Loading players" paused={!pool.data && pool.isPaused} loading={searching || pool.isLoading} error={pool.error}
          empty={filtered ? "No players match these filters." : "No eligible players are available yet."} retry={() => void pool.refetch()} />
      ) : null}
      {!searching && filtered && pool.data && !pool.error && !deduped.size ? (
        <ActionButton variant="secondary" onPress={() => form.reset()}>Clear filters</ActionButton>
      ) : null}
      {!searching ? Array.from(deduped.values(), (player) => {
        const picked = pickedIds.has(player.registrationId);
        const missingPrice = budgeted && player.price === null;
        const disabled = picked || missingPrice;
        return (
          <Pressable key={player.registrationId} accessibilityRole="button"
            accessibilityState={{ disabled, selected: picked }} disabled={disabled}
            onPress={() => onPick(player)} style={[styles.player, disabled && styles.disabled]}>
            <View style={styles.grow}>
              <Text style={shared.cardTitle}>{player.name}</Text>
              <Text style={shared.body}>{player.teamName} · {squadRoleLabel(player.role)}</Text>
            </View>
            <Text style={shared.body}>{picked ? "In squad" : missingPrice ? "Price unavailable" : budgeted ? formatMoney(player.price) : "Select"}</Text>
          </Pressable>
        );
      }) : null}
      {!searching && pool.hasNextPage ? (
        <ActionButton variant="secondary" loading={pool.isFetchingNextPage}
          onPress={() => void pool.fetchNextPage()}>More players</ActionButton>
      ) : null}
    </View>
  );
}

export function FantasyTransferHistory({ tournamentId, timezone }: { tournamentId: string; timezone: string }) {
  const query = useFantasyTransfers(tournamentId);
  const transfers = new Map(
    query.data?.pages.flatMap(({ data }) => data.map((item) => [item.id, item] as const)),
  );
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  return (
    <View style={styles.stack}>
      {query.error || !transfers.size ? (
        <FantasyQueryState label="Loading transfer history" paused={!query.data && query.isPaused} loading={query.isLoading} error={query.error} empty="You haven’t made any transfers."
          retry={() => void query.refetch()} />
      ) : null}
      {Array.from(transfers.values(), (transfer) => (
        <Card key={transfer.id} style={styles.stack}>
          <Text style={shared.body}>{transfer.matchNumber == null ? "" : `Match ${transfer.matchNumber} · `}{date.format(new Date(transfer.createdAt))}</Text>
          <Text style={shared.cardTitle}>{transfer.incomingPlayerName} in</Text>
          <Text style={shared.body}>{transfer.outgoingPlayerName} out</Text>
          {transfer.purchasePrice !== null || transfer.salePrice !== null ? (
            <Text style={shared.body}>Bought {formatMoney(transfer.purchasePrice)} · Sold {formatMoney(transfer.salePrice)}</Text>
          ) : null}
        </Card>
      ))}
      {query.hasNextPage ? (
        <ActionButton variant="secondary" loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage()}>More transfers</ActionButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  grow: { flex: 1 },
  player: {
    minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, padding: 10,
    borderRadius: 12, backgroundColor: theme.colors.surface,
  },
  disabled: { opacity: 0.65 },
});
