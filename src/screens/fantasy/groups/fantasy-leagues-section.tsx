import { Link, router } from "expo-router";
import { ChevronRight, KeyRound, Plus, Shield } from "lucide-react-native";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { isNotFound } from "@/features/fantasy/format";
import {
  useCreateFantasyGroup,
  type useFantasyGroups,
  type useFantasyStandings,
} from "@/features/fantasy/hooks";
import type { FantasyGroup } from "@/features/fantasy/types";
import { toast } from "@/lib/sonner";
import { AuthField } from "@/screens/auth/auth-field";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";

export function FantasyLeaguesSection({
  tournamentId,
  tournamentName,
  groups,
  overall,
}: {
  tournamentId: string;
  tournamentName: string;
  groups: ReturnType<typeof useFantasyGroups>;
  overall: ReturnType<typeof useFantasyStandings>;
}) {
  const [creating, setCreating] = useState(false);
  const closed = isNotFound(groups.error);
  const available = Boolean(groups.data) && !closed;
  const rows = new Map(
    groups.data?.pages.flatMap((page) =>
      page.data.map((group) => [group.id, group] as const),
    ),
  );
  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>
          Standings
        </Text>
        {overall.data ? (
          <LeagueRow
            name="Overall standings"
            detail={tournamentName}
            rank={overall.data.pages[0]?.myStanding?.rank}
            onPress={() =>
              router.push({
                pathname: "/fantasy-general-standings",
                params: { tournamentId },
              })
            }
          />
        ) : null}
        {!overall.data || overall.error ? (
          <FantasyQueryState
            label="Loading standings"
            paused={!overall.data && overall.isPaused}
            loading={overall.isLoading}
            error={isNotFound(overall.error) ? null : overall.error}
            empty="Overall standings aren’t available yet."
            retry={() => void overall.refetch()}
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>
          Private leagues
        </Text>
        {available && !rows.size ? (
          <Text style={styles.description}>Play with friends using the same squad and points.</Text>
        ) : null}
        {groups.error || !available ? (
          <FantasyQueryState
            label="Loading private leagues"
            paused={!groups.data && groups.isPaused}
            loading={groups.isLoading}
            error={closed ? null : groups.error}
            empty={
              closed
                ? "Fantasy leagues aren’t open for this tournament."
                : "Create a private league or join with an invite."
            }
            retry={() => void groups.refetch()}
          />
        ) : null}
        {!closed
          ? Array.from(rows.values(), (group) => (
              <PrivateLeagueRow key={group.id} group={group} />
            ))
          : null}
        {available && groups.hasNextPage ? (
          <ActionButton
            variant="secondary"
            size="compact"
            loading={groups.isFetchingNextPage}
            onPress={() => void groups.fetchNextPage({ cancelRefetch: false })}
          >
            More leagues
          </ActionButton>
        ) : null}
      </View>

      <View style={styles.actions}>
        <View style={styles.flex}>
          <ActionButton
            size="compact"
            variant="secondary"
            icon={<KeyRound size={17} color={colors.accent} />}
            onPress={() => router.push("/fantasy-invite")}
          >
            Join league
          </ActionButton>
        </View>
        <View style={styles.flex}>
          <ActionButton
            size="compact"
            disabled={!available}
            icon={<Plus size={17} color={colors.ink} />}
            onPress={() => setCreating(true)}
          >
            Create league
          </ActionButton>
        </View>
      </View>

      <OrganizerLink />
      <BottomSheet
        open={creating && available}
        onClose={() => setCreating(false)}
        title="Create private league"
      >
        {creating && available ? (
          <CreateGroupForm
            tournamentId={tournamentId}
            onSaved={(groupId) => {
              setCreating(false);
              router.push({
                pathname: "/fantasy-group",
                params: { tournamentId, groupId },
              });
            }}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

function OrganizerLink() {
  return (
    <Link href="/leagues" style={styles.organizer}>
      Organizer leagues
    </Link>
  );
}

function PrivateLeagueRow({ group }: { group: FantasyGroup }) {
  return (
    <LeagueRow
      name={group.name}
      detail={`${group.memberCount} ${group.memberCount === 1 ? "member" : "members"}${group.isOwner ? " · Owner" : ""}`}
      rank={group.myRank ?? undefined}
      onPress={() =>
        router.push({
          pathname: "/fantasy-group",
          params: { tournamentId: group.tournamentId, groupId: group.id },
        })
      }
    />
  );
}

function LeagueRow({
  name,
  detail,
  rank,
  onPress,
}: {
  name: string;
  detail: string;
  rank?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${detail}, ${rank == null ? "no rank yet" : `your rank ${rank}`}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.crest}>
        <Shield size={17} color={colors.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      {rank != null && <Text style={styles.rank}>#{rank.toLocaleString()}</Text>}
      <ChevronRight size={17} color={colors.textMuted} />
    </Pressable>
  );
}

function CreateGroupForm({
  tournamentId,
  onSaved,
}: {
  tournamentId: string;
  onSaved: (groupId: string) => void;
}) {
  const { mutateAsync } = useCreateFantasyGroup(tournamentId);
  const form = useForm({ defaultValues: { name: "" } });
  const submitting = useRef(false);
  const submit = form.handleSubmit(async ({ name }) => {
    form.clearErrors("root");
    try {
      const group = await mutateAsync(name.trim());
      onSaved(group.id);
      toast.success("Private league created.");
    } catch (error) {
      form.setError("root", {
        message:
          error instanceof Error
            ? error.message
            : "Could not create the league.",
      });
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
      <AuthField
        control={form.control}
        name="name"
        label="League name"
        maxLength={150}
        editable={!form.formState.isSubmitting}
        rules={{
          validate: (value) => Boolean(value.trim()) || "Enter a league name.",
        }}
      />
      {form.formState.errors.root?.message ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {form.formState.errors.root.message}
        </Text>
      ) : null}
      <ActionButton
        loading={form.formState.isSubmitting}
        onPress={() => void submitOnce()}
      >
        Create league
      </ActionButton>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  container: { gap: 14, marginTop: 22 },
  description: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.textMuted },
  actions: { flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  section: { gap: 8 },
  heading: { color: colors.text, fontFamily: fonts.display, fontSize: 26 },
  row: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.deep,
  },
  pressed: { backgroundColor: colors.secondary },
  crest: { padding: 8, borderRadius: 9, backgroundColor: colors.deep },
  name: { color: colors.text, fontFamily: fonts.label, fontSize: 17 },
  detail: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13 },
  rank: {
    color: colors.accent,
    fontFamily: fonts.display,
    fontSize: 23,
    fontVariant: ["tabular-nums"],
  },
  organizer: {
    color: colors.textMuted,
    fontFamily: fonts.label,
    fontSize: 14,
    paddingVertical: 12,
  },
  stack: { gap: 10 },
  error: { color: colors.warning, fontFamily: fonts.label },
});
