import { setStringAsync } from "expo-clipboard";
import { createURL } from "expo-linking";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { Stack } from "expo-router/stack";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { DateTimeField } from "@/components/date-time-field";
import { theme } from "@/constants/theme";
import { isForbidden } from "@/features/fantasy/format";
import {
  useCreateFantasyInvitation,
  useFantasyGroupStandings,
  useFantasyInvitations,
  useRevokeFantasyInvitation,
} from "@/features/fantasy/hooks";
import { fantasyInvitePath, isFantasyId } from "@/features/fantasy/invite-link";
import type { FantasyInvitation } from "@/features/fantasy/types";
import { AppToaster, toast } from "@/lib/sonner";
import { AuthField } from "@/screens/auth/auth-field";
import { FantasyQueryState } from "@/screens/fantasy/fantasy-query-state";
import { FantasyStandings } from "@/screens/fantasy/fantasy-standings";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { QueryState } from "@/screens/shared/query-state";
import {
  Card,
  SectionHeading,
  dashboardStyles as shared,
} from "@/screens/shared/ui";

export function FantasyGroupScreen() {
  const { tournamentId, groupId } = useLocalSearchParams<{
    tournamentId?: string;
    groupId?: string;
  }>();
  if (!isFantasyId(tournamentId) || !isFantasyId(groupId)) {
    return (
      <View style={[shared.screen, shared.scroll]}>
        <QueryState empty="This league link is incomplete." />
      </View>
    );
  }
  return (
    <GroupDetail
      key={`${tournamentId}:${groupId}`}
      tournamentId={tournamentId}
      groupId={groupId}
    />
  );
}

function GroupDetail({
  tournamentId,
  groupId,
}: {
  tournamentId: string;
  groupId: string;
}) {
  const focused = useIsFocused();
  const standings = useFantasyGroupStandings(tournamentId, groupId, focused);
  const first = standings.data?.pages[0];
  const pullRefresh = usePullRefresh(() => standings.refetch());
  const denied = isForbidden(standings.error);
  const [manageInvites, setManageInvites] = useState(false);

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={[styles.contentStyle, styles.page]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl tintColor={theme.colors.accent} {...pullRefresh} />
      }
    >
      <Stack.Screen options={{ title: first?.groupName ?? "Private league" }} />
      {denied ? (
        <Card style={styles.stack}>
          <Text style={shared.cardTitle}>This league is private</Text>
          <Text style={shared.body}>
            Join using a valid invite to see its standings.
          </Text>
          <ActionButton
            variant="secondary"
            onPress={() => router.navigate("/fantasy-invite")}
          >
            Join with code
          </ActionButton>
        </Card>
      ) : (
        <>
          <FantasyStandings
            pages={standings.data?.pages}
            paused={!standings.data && standings.isPaused}
            loading={standings.isLoading}
            error={standings.error}
            hasMore={standings.hasNextPage}
            loadingMore={standings.isFetchingNextPage}
            onMore={() =>
              void standings.fetchNextPage({ cancelRefetch: false })
            }
            onRefresh={() => void standings.refetch()}
          />
          {first?.isOwner ? (
            <>
              <ActionButton
                variant="secondary"
                size="compact"
                onPress={() => setManageInvites(!manageInvites)}
              >
                {manageInvites ? "Hide invites" : "Manage invites"}
              </ActionButton>
              {manageInvites ? (
                <Invitations tournamentId={tournamentId} groupId={groupId} />
              ) : null}
            </>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

type Editor =
  | { kind: "create" }
  | { kind: "share"; token: string }
  | { kind: "revoke"; invitation: FantasyInvitation };

function Invitations({
  tournamentId,
  groupId,
}: {
  tournamentId: string;
  groupId: string;
}) {
  const invitations = useFantasyInvitations(tournamentId, groupId);
  const revoke = useRevokeFantasyInvitation(tournamentId, groupId);
  const [editor, setEditor] = useState<Editor | null>(null);
  const denied = isForbidden(invitations.error);
  if (denied)
    return (
      <QueryState
        error={invitations.error}
        retry={() => void invitations.refetch()}
      />
    );

  const rows = invitations.data?.data ?? [];
  const title =
    editor?.kind === "share"
      ? "Share invite"
      : editor?.kind === "revoke"
        ? "Revoke invite"
        : "Create invite";
  return (
    <View style={styles.stack}>
      <SectionHeading
        action="+ Create"
        onPress={() => setEditor({ kind: "create" })}
      >
        Invitations
      </SectionHeading>
      {invitations.error || !rows.length ? (
        <FantasyQueryState
          label="Loading invitations"
          paused={!invitations.data && invitations.isPaused}
          loading={invitations.isLoading}
          error={invitations.error}
          empty="No invitations yet."
          retry={() => void invitations.refetch()}
        />
      ) : null}
      {rows.map((invite) => (
        <Card key={invite.id} style={styles.stack}>
          <Text style={shared.cardTitle}>
            {invite.email ?? "Anyone with the link"}
          </Text>
          <Text style={shared.body}>
            {invite.usesCount} of {invite.maxUses} used · Expires{" "}
            {new Date(invite.expiresAt).toLocaleString()}
          </Text>
          {invite.revokedAt ? (
            <Text style={styles.warning}>Revoked</Text>
          ) : (
            <ActionButton
              size="compact"
              variant="secondary"
              onPress={() => {
                revoke.reset();
                setEditor({ kind: "revoke", invitation: invite });
              }}
            >
              Revoke invite
            </ActionButton>
          )}
        </Card>
      ))}
      <BottomSheet
        open={editor !== null}
        title={title}
        onClose={() => setEditor(null)}
      >
        {editor?.kind === "create" ? (
          <CreateInviteForm
            tournamentId={tournamentId}
            groupId={groupId}
            onCreated={(token) => {
              setEditor((current) =>
                current?.kind === "create" ? { kind: "share", token } : current,
              );
            }}
          />
        ) : null}
        {editor?.kind === "share" ? <ShareInvite token={editor.token} /> : null}
        {editor?.kind === "revoke" ? (
          <View style={styles.stack}>
            <Text style={shared.body}>
              Revoking this invite prevents anyone else from using the link.
              Current members keep access.
            </Text>
            {revoke.error ? (
              <Text accessibilityRole="alert" style={styles.warning}>
                {revoke.error.message}
              </Text>
            ) : null}
            <ActionButton
              variant="danger"
              loading={revoke.isPending}
              onPress={() =>
                revoke.mutate(editor.invitation.id, {
                  onSuccess: () => {
                    setEditor(null);
                    toast.success("Invite revoked.");
                  },
                })
              }
            >
              Revoke invite
            </ActionButton>
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

function CreateInviteForm({
  tournamentId,
  groupId,
  onCreated,
}: {
  tournamentId: string;
  groupId: string;
  onCreated: (token: string) => void;
}) {
  const mutation = useCreateFantasyInvitation(tournamentId, groupId);
  const [defaultExpiry] = useState(() =>
    new Date(Date.now() + 7 * 24 * 60 * 60_000).toISOString(),
  );
  const form = useForm({
    defaultValues: { maxUses: "1", expiresAt: defaultExpiry, email: "" },
  });
  const submitting = useRef(false);
  const submit = form.handleSubmit(async ({ maxUses, expiresAt, email }) => {
    form.clearErrors("root");
    try {
      const invitation = await mutation.mutateAsync({
        maxUses: Number(maxUses),
        expiresAt,
        email: email.trim() || null,
      });
      onCreated(invitation.token);
      mutation.reset();
    } catch (error) {
      form.setError("root", {
        message:
          error instanceof Error
            ? error.message
            : "Could not create the invite.",
      });
    }
  });
  const busy = form.formState.isSubmitting;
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
        name="maxUses"
        label="Maximum uses"
        keyboardType="number-pad"
        editable={!busy}
        maxLength={4}
        rules={{
          validate: (value) =>
            (/^\d+$/.test(value) &&
              Number(value) >= 1 &&
              Number(value) <= 1000) ||
            "Enter a whole number from 1 to 1000.",
        }}
      />
      <Controller
        control={form.control}
        name="expiresAt"
        rules={{
          validate: (value) =>
            Date.parse(value) > Date.now() ||
            "Choose a future expiration date.",
        }}
        render={({ field, fieldState }) => (
          <DateTimeField
            label="Expires at"
            value={field.value}
            onChange={field.onChange}
            disabled={busy}
            error={fieldState.error?.message}
          />
        )}
      />
      <AuthField
        control={form.control}
        name="email"
        label="Restrict to email (optional)"
        keyboardType="email-address"
        maxLength={255}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
        rules={{
          validate: (value) =>
            !value.trim() ||
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ||
            "Enter a valid email.",
        }}
      />
      {form.formState.errors.root?.message ? (
        <Text accessibilityRole="alert" style={styles.warning}>
          {form.formState.errors.root.message}
        </Text>
      ) : null}
      <ActionButton loading={busy} onPress={() => void submitOnce()}>
        Create invite
      </ActionButton>
    </View>
  );
}

function ShareInvite({ token }: { token: string }) {
  const link = createURL(fantasyInvitePath, {
    isTripleSlashed: true,
    queryParams: { token },
  });
  const [status, setStatus] = useState<string>();
  async function copy() {
    try {
      if (await setStringAsync(link)) {
        setStatus(undefined);
        toast.success("Invite link copied.", { toasterId: "invite", id: "invite-copied" });
        return;
      }
    } catch {
      // The displayed link can still be copied manually.
    }
    setStatus("Couldn’t copy the link. Select it above to copy it manually.");
  }
  async function share() {
    try {
      setStatus(undefined);
      await Share.share(
        Platform.OS === "ios"
          ? { message: "Join my Dream-Team fantasy group.", url: link }
          : { message: `Join my Dream-Team fantasy group. ${link}` },
      );
    } catch {
      setStatus("Couldn’t open the share menu. You can copy the link instead.");
    }
  }
  return (
    <View style={styles.stack}>
      <Text style={shared.body}>
        Copy or share this link before closing. You can’t retrieve the code
        later.
      </Text>
      <Text selectable style={shared.body}>
        {link}
      </Text>
      <AppToaster id="invite" />
      <ActionButton onPress={() => void copy()}>Copy link</ActionButton>
      {Platform.OS !== "web" ? (
        <ActionButton variant="secondary" onPress={() => void share()}>
          Share link
        </ActionButton>
      ) : null}
      {status ? (
        <Text accessibilityLiveRegion="polite" style={shared.body}>
          {status}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contentStyle: { paddingHorizontal: 8, paddingBottom: 28, paddingTop: 6 },
  page: { width: "100%", maxWidth: 680, alignSelf: "center", gap: 12 },
  stack: { gap: 10, marginTop: 8 },
  warning: { color: theme.colors.warning, fontFamily: theme.fonts.label },
});
