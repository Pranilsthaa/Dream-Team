import { router } from "expo-router";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { isNotFound } from "@/features/fantasy/format";
import { useCreateFantasyGroup, useFantasyGroups } from "@/features/fantasy/hooks";
import { AuthField } from "@/screens/auth/auth-field";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { TournamentPicker } from "@/screens/shared/tournament-picker";
import { Card, SectionHeading, dashboardStyles as shared } from "@/screens/shared/ui";

export function FantasyGroupsPanel({
  tournamentId,
  createRequested,
  onCloseCreate,
}: {
  tournamentId?: string;
  createRequested: boolean;
  onCloseCreate: () => void;
}) {
  const groups = useFantasyGroups(tournamentId);
  const [creating, setCreating] = useState(false);
  const available = Boolean(groups.data) && !isNotFound(groups.error);
  const rows = groups.data?.pages.flatMap((page) => page.data) ?? [];
  const unique = new Map(rows.map((group) => [group.id, group]));
  function close() {
    setCreating(false);
    onCloseCreate();
  }

  return (
    <View style={styles.stack}>
      <SectionHeading action={available ? "+ Create" : undefined} onPress={() => setCreating(true)}>
        Private fantasy groups
      </SectionHeading>
      <TournamentPicker />
      <ActionButton variant="secondary" onPress={() => router.navigate("/fantasy-invite")}>Join with code</ActionButton>
      {tournamentId && (groups.error || !rows.length) ? (
        <FantasyQueryState label="Loading fantasy groups" paused={!groups.data && groups.isPaused} loading={groups.isLoading} error={isNotFound(groups.error) ? null : groups.error}
          empty={isNotFound(groups.error) ? "Fantasy entries aren’t open for this tournament." : "You haven’t joined any groups in this tournament."}
          retry={() => void groups.refetch()} />
      ) : null}
      {available ? Array.from(unique.values(), (group) => (
        <Card key={group.id}>
          <Pressable accessibilityRole="button" style={styles.row} onPress={() => router.push({
            pathname: "/fantasy-group", params: { groupId: group.id, tournamentId: group.tournamentId },
          })}>
            <Text style={shared.cardTitle}>{group.name}</Text>
            <Text style={shared.body}>
              {group.memberCount} {group.memberCount === 1 ? "member" : "members"} · {group.isOwner ? "Creator" : "Member"}
            </Text>
          </Pressable>
        </Card>
      )) : null}
      {available && groups.hasNextPage ? (
        <ActionButton variant="secondary" loading={groups.isFetchingNextPage}
          onPress={() => void groups.fetchNextPage({ cancelRefetch: false })}>More groups</ActionButton>
      ) : null}
      {isNotFound(groups.error) ? (
        <ActionButton variant="secondary" onPress={() => void groups.refetch()}>Refresh fantasy groups</ActionButton>
      ) : null}
      <BottomSheet open={Boolean(tournamentId && available && (creating || createRequested))} onClose={close}
        title="Create private group">
        {tournamentId && available && (creating || createRequested) ? (
          <CreateGroupForm tournamentId={tournamentId} onSaved={(groupId) => {
            close();
            router.push({ pathname: "/fantasy-group", params: { tournamentId, groupId } });
          }} />
        ) : null}
      </BottomSheet>
    </View>
  );
}

function CreateGroupForm({ tournamentId, onSaved }: { tournamentId: string; onSaved: (groupId: string) => void }) {
  const { mutateAsync } = useCreateFantasyGroup(tournamentId);
  const form = useForm({ defaultValues: { name: "" } });
  const submitting = useRef(false);
  const submit = form.handleSubmit(async ({ name }) => {
    form.clearErrors("root");
    try {
      const group = await mutateAsync(name.trim());
      onSaved(group.id);
    } catch (error) {
      form.setError("root", { message: error instanceof Error ? error.message : "Could not create the group." });
    }
  });
  async function submitOnce() {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await submit();
    } finally {
      submitting.current = false;
    }
  }
  return (
    <View style={styles.stack}>
      <AuthField control={form.control} name="name" label="Group name" maxLength={150} editable={!form.formState.isSubmitting}
        rules={{ validate: (value) => Boolean(value.trim()) || "Enter a group name." }} />
      {form.formState.errors.root?.message ? (
        <Text accessibilityRole="alert" style={styles.error}>{form.formState.errors.root.message}</Text>
      ) : null}
      <ActionButton loading={form.formState.isSubmitting} onPress={() => void submitOnce()}>Create group</ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10, marginBottom: 14 },
  row: { minHeight: 48, justifyContent: "center", gap: 4 },
  error: { color: theme.colors.warning, fontFamily: theme.fonts.label },
});
