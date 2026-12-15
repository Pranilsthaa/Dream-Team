import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { ScrollView, StyleSheet, Text } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { useRedeemFantasyInvitation } from "@/features/fantasy/hooks";
import { isFantasyId, readFantasyInvite } from "@/features/fantasy/invite-link";
import { usePendingFantasyInvite, type PendingFantasyInvite } from "@/features/fantasy/pending-invite";
import { ApiError } from "@/lib/api/api-error";
import { toast } from "@/lib/sonner";
import { useAuth } from "@/providers/auth-provider";
import { AuthField } from "@/screens/auth/auth-field";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";

export function FantasyInviteScreen() {
  const { token: linkToken, invalidInvite } = useLocalSearchParams<{ token?: string | string[]; invalidInvite?: string }>();
  const { session, controller } = useAuth();
  const userId = session.user?.id;
  const pending = usePendingFantasyInvite((state) => state.pending);
  const { mutateAsync } = useRedeemFantasyInvitation();
  const form = useForm({ defaultValues: { code: "" } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const started = useRef<PendingFantasyInvite | null>(null);
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const acceptLink = useEffectEvent((input: string | string[]) => {
    const token = typeof input === "string" ? readFantasyInvite(input) : undefined;
    if (token) {
      usePendingFantasyInvite.setState({ pending: { token, accountId: userId } });
    }
    router.setParams({ token: undefined, invalidInvite: token ? undefined : "1" });
  });

  useEffect(() => {
    if (linkToken !== undefined) acceptLink(linkToken);
  }, [linkToken]);

  async function redeem(invite: PendingFantasyInvite) {
    if (!userId || (invite.accountId && invite.accountId !== userId)) return;
    const attempt = invite.accountId ? invite : { ...invite, accountId: userId };
    started.current = attempt;
    if (attempt !== invite) usePendingFantasyInvite.setState({ pending: attempt });
    const isCurrent = () => active.current
      && usePendingFantasyInvite.getState().pending === attempt
      && controller.store.getState().user?.id === userId;
    setBusy(true);
    setError(undefined);
    try {
      const result = await mutateAsync(attempt.token);
      if (!isCurrent()) return;
      usePendingFantasyInvite.setState({ pending: null });
      if (result.alreadyMember) toast.info("You’re already in this league.");
      else toast.success("You joined the league.");
      router.replace({ pathname: "/fantasy-group", params: { tournamentId: result.tournamentId, groupId: result.groupId } });
    } catch (failure) {
      if (!isCurrent()) return;
      if (failure instanceof ApiError && failure.status === 409
          && failure.details?.code === "FANTASY_SQUAD_REQUIRED" && isFantasyId(failure.details.tournamentId)) {
        const tournamentId = failure.details.tournamentId;
        usePendingFantasyInvite.setState({ pending: { ...attempt, squadTournamentId: tournamentId } });
        toast.info("Save your squad to join this league.");
        router.replace({ pathname: "/squad", params: { tournamentId } });
        return;
      }
      setError(failure instanceof Error ? failure.message : "Could not join the league.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  const startRedemption = useEffectEvent((invite: PendingFantasyInvite) => void redeem(invite));
  useEffect(() => {
    if (linkToken === undefined && !invalidInvite && userId && pending && !pending.squadTournamentId && started.current !== pending && !busy) {
      startRedemption(pending);
    }
  }, [busy, invalidInvite, linkToken, pending, userId]);

  const submit = form.handleSubmit(({ code }) => {
    const token = readFantasyInvite(code);
    if (!token) return;
    setError(undefined);
    if (invalidInvite) router.setParams({ invalidInvite: undefined });
    usePendingFantasyInvite.setState({ pending: { token, accountId: userId } });
  });

  if (linkToken === undefined && !invalidInvite && pending && session.status === "signed-out") return <Redirect href="/" />;

  return (
    <ScrollView style={shared.screen} contentContainerStyle={shared.scroll} keyboardShouldPersistTaps="handled">
      <Card style={styles.stack}>
        <Text style={shared.body}>Paste the invite link or code from your league organizer.</Text>
        <AuthField control={form.control} name="code" label="Invite link or code"
          autoCapitalize="none" autoCorrect={false} editable={!busy} maxLength={2048}
          rules={{ validate: (value) => Boolean(readFantasyInvite(value)) || "Enter a valid invite link or code." }}
        />
        {error || invalidInvite ? (
          <Text accessibilityRole="alert" style={styles.error}>{error ?? "This invite link doesn’t contain a valid code."}</Text>
        ) : null}
        <ActionButton loading={busy} onPress={() => void submit()}>Join league</ActionButton>
        {pending?.squadTournamentId && userId === pending.accountId ? (
          <ActionButton variant="secondary" onPress={() => router.replace({
            pathname: "/squad", params: { tournamentId: pending.squadTournamentId },
          })}>Build squad to join</ActionButton>
        ) : null}
        {pending && !pending.squadTournamentId && error ? (
          <ActionButton variant="secondary" disabled={busy} onPress={() => void redeem(pending)}>Retry invite</ActionButton>
        ) : null}
        {pending ? (
          <ActionButton variant="secondary" disabled={busy} onPress={() => {
            usePendingFantasyInvite.setState({ pending: null });
            setError(undefined);
          }}>Clear pending invite</ActionButton>
        ) : null}
        {!userId ? <ActionButton variant="secondary" onPress={() => router.replace("/")}>Sign in</ActionButton> : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, marginTop: 12 },
  error: { color: theme.colors.warning, fontFamily: theme.fonts.label },
});
