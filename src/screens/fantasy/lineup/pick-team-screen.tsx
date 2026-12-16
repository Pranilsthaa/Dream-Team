import {
  Redirect,
  useIsFocused,
  useLocalSearchParams,
  useNavigation,
} from "expo-router";
import { Stack } from "expo-router/stack";
import { Check, X } from "lucide-react-native";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { theme } from "@/constants/theme";
import { isConflict } from "@/features/fantasy/format";
import {
  useFantasyEntry,
  useFantasyOverview,
  useSaveFantasySquad,
} from "@/features/fantasy/hooks";
import { isFantasyId } from "@/features/fantasy/invite-link";
import {
  changeLineup,
  lineupInput,
  sameLineup,
  type LineupChange,
} from "@/features/fantasy/lineup";
import type { FantasyOverview, SquadPick } from "@/features/fantasy/types";
import { toast } from "@/lib/sonner";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { QueryState } from "@/screens/shared/query-state";
import { dashboardStyles as shared } from "@/screens/shared/ui";

import { LineupPlaceholder } from "../cricket-ground";
import { useEditableFixture } from "../editable-fixture";
import { FixtureGround } from "./fixture-ground";

export function PickTeamScreen() {
  const { tournamentId: target, matchId } = useLocalSearchParams<{
    tournamentId?: string;
    matchId?: string;
  }>();
  const tournamentId = isFantasyId(target) ? target : undefined;
  const focused = useIsFocused();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const overview = useFantasyOverview(tournamentId, focused);

  if (tournamentId && isFantasyId(matchId)) {
    return (
      <Redirect
        href={{ pathname: "/match-points", params: { tournamentId, matchId } }}
      />
    );
  }

  return (
    <ScrollView
      ref={scroll}
      style={shared.screen}
      contentContainerStyle={shared.scroll}
    >
      {overview.data?.isOpen ? (
        <>
          {overview.error ? (
            <QueryState
              error={overview.error}
              retry={() => void overview.refetch()}
            />
          ) : null}
          <EditableLineup
            key={overview.data.editableFixture?.id ?? "current"}
            overview={overview.data}
            focused={focused}
            stale={Boolean(overview.error)}
            showSwapTargets={(fromStarter) => {
              if (fromStarter) scroll.current?.scrollToEnd({ animated: true });
              else scroll.current?.scrollTo({ y: 0, animated: true });
            }}
          />
        </>
      ) : overview.isLoading ? (
        <LineupPlaceholder loadingHeader />
      ) : (
        <FantasyQueryState
          label="Loading team"
          paused={Boolean(tournamentId) && overview.isPaused}
          error={overview.error}
          empty="No tournament lineup is available."
          retry={() => void overview.refetch()}
        />
      )}
    </ScrollView>
  );
}

function EditableLineup({
  overview,
  focused,
  stale,
  showSwapTargets,
}: {
  overview: FantasyOverview;
  focused: boolean;
  stale: boolean;
  showSwapTargets: (fromStarter: boolean) => void;
}) {
  const { editableFixture, tournamentId } = overview;
  const matchId = editableFixture?.id;
  const fixture = useEditableFixture(tournamentId, matchId, focused);
  const entry = useFantasyEntry(
    tournamentId,
    matchId,
    focused && overview.hasEntry,
  );
  const save = useSaveFantasySquad(tournamentId);
  const saving = useRef(false);
  const [draft, setDraft] = useState<{
    squadId: string;
    version: number;
    picks: SquadPick[];
  }>();
  const squad = entry.data;
  const picks = draft?.picks ?? squad?.picks ?? [];
  const draftIsStale =
    draft &&
    (draft.squadId !== squad?.squadId || draft.version !== squad?.version);
  const scheduled = editableFixture
    ? new Date(editableFixture.date).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: overview.timezone ?? "UTC",
      })
    : undefined;
  const canEdit = Boolean(
    matchId &&
    !stale &&
    !entry.data?.isLocked &&
    (!fixture || fixture.status === "upcoming"),
  );
  const captain = picks.find((pick) => pick.isCaptain);
  const viceCaptain = picks.find((pick) => pick.isViceCaptain);
  const editable = canEdit && !draftIsStale && squad?.matchId === matchId;

  const discard = useCallback(() => {
    if (!saving.current) setDraft(undefined);
  }, []);

  function edit(player: SquadPick, change: LineupChange) {
    if (!editable || !squad || saving.current) return;
    const next = changeLineup(picks, player, change);
    if (!draft && change.kind !== "substitute") {
      void persist(
        next,
        `${player.playerName} is now ${change.kind === "captain" ? "captain" : "vice-captain"}.`,
      );
      return;
    }
    setDraft(
      sameLineup(next, squad.picks)
        ? undefined
        : {
            squadId: squad.squadId,
            version: squad.version,
            picks: next,
          },
    );
  }

  async function persist(next: SquadPick[], message: string) {
    if (saving.current || !editable || !squad || !matchId) return;
    saving.current = true;
    try {
      await save.mutateAsync({
        matchId,
        expectedVersion: draft?.version ?? squad.version,
        picks: lineupInput(next),
      });
      setDraft(undefined);
      toast.success(message, { id: "lineup-saved" });
    } catch (error) {
      if (!isConflict(error)) void entry.refetch();
      toast.error(
        isConflict(error)
          ? "The lineup changed. Review the latest team before saving."
          : error instanceof Error
            ? error.message
            : "Could not save the lineup. Try again.",
      );
    } finally {
      saving.current = false;
    }
  }

  if (!entry.data && entry.isLoading) {
    return (
      <LineupPlaceholder
        loadingHeader
        startingSize={overview.ruleSet.startingSize}
        squadSize={overview.ruleSet.squadSize}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.match}>
          {editableFixture
            ? `Match ${editableFixture.matchNumber}`
            : "Tournament squad"}
        </Text>
        {fixture ? (
          <Text style={styles.teams}>
            {fixture.team1.code} v {fixture.team2.code}
          </Text>
        ) : null}
        {scheduled && canEdit ? (
          <Text style={shared.body}>Scheduled {scheduled}</Text>
        ) : null}
        {!canEdit ? (
          <Text style={shared.body}>
            {stale
              ? "Refresh to check whether lineup edits are open."
              : "Lineup edits are closed."}
          </Text>
        ) : null}
      </View>
      {draft ? (
        <DraftActions
          saving={save.isPending}
          canConfirm={editable}
          onDiscard={discard}
          onConfirm={() => void persist(draft.picks, "Lineup saved.")}
        />
      ) : null}
      {draftIsStale && !save.isPending ? (
        <Text accessibilityRole="alert" style={styles.warning}>
          The saved lineup changed. Tap X to discard these edits and view the
          latest team.
        </Text>
      ) : null}
      {squad ? (
        <View style={styles.leadership}>
          <Leadership label="Captain" name={captain?.playerName} />
          <Leadership label="Vice-captain" name={viceCaptain?.playerName} />
        </View>
      ) : null}
      <FixtureGround
        overview={overview}
        matchId={matchId}
        entry={entry}
        canEdit={canEdit && !draftIsStale}
        draft={draft?.picks}
        saving={save.isPending}
        onChange={edit}
        fixture={fixture}
        showSwapTargets={showSwapTargets}
      />
    </View>
  );
}

function DraftActions({
  saving,
  canConfirm,
  onDiscard,
  onConfirm,
}: {
  saving: boolean;
  canConfirm: boolean;
  onDiscard: () => void;
  onConfirm: () => void;
}) {
  const navigation = useNavigation();
  useLayoutEffect(() => {
    // Restore the normal back button when the draft is saved, discarded or replaced.
    return () =>
      navigation.setOptions({
        headerTitleAlign: undefined,
        headerLeft: undefined,
        headerRight: undefined,
        gestureEnabled: undefined,
      });
  }, [navigation]);

  useLayoutEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        onDiscard();
        return true;
      },
    );
    return () => subscription.remove();
  }, [onDiscard]);

  return (
    <Stack.Screen
      options={{
        gestureEnabled: false,
        headerTitleAlign: "center",
        headerLeft: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Discard lineup changes"
            disabled={saving}
            onPress={onDiscard}
            style={({ pressed }) => [
              styles.action,
              (saving || pressed) && styles.dim,
            ]}
          >
            <X size={23} color={colors.text} />
          </Pressable>
        ),
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save lineup changes"
            accessibilityState={{ busy: saving }}
            disabled={!canConfirm || saving}
            onPress={onConfirm}
            style={({ pressed }) => [
              styles.action,
              styles.confirm,
              (!canConfirm || pressed) && styles.dim,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={colors.ink} size="small" />
            ) : (
              <Check size={23} strokeWidth={2.6} color={colors.ink} />
            )}
          </Pressable>
        ),
      }}
    />
  );
}

function Leadership({ label, name }: { label: string; name?: string }) {
  return (
    <View style={styles.leader}>
      <Text style={shared.body}>{label}</Text>
      <Text style={styles.leaderName}>{name ?? "Unassigned"}</Text>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  stack: { gap: 8 },
  warning: { color: colors.warning, fontFamily: fonts.label },
  action: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  confirm: { backgroundColor: colors.accent },
  dim: { opacity: 0.55 },
  header: { alignItems: "center", paddingVertical: 8, gap: 2 },
  match: { color: colors.text, fontFamily: fonts.display, fontSize: 32 },
  teams: { color: colors.accent, fontFamily: fonts.label, fontSize: 15 },
  leadership: { flexDirection: "row", gap: 8 },
  leader: {
    flex: 1,
    backgroundColor: colors.deep,
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  leaderName: { color: colors.accent, fontFamily: fonts.label, fontSize: 16 },
});
