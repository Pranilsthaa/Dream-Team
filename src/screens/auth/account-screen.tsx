import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ActionButton } from "@/components/action-button";
import { HashLoader } from "@/components/hash-loader";
import { theme } from "@/constants/theme";
import { supportsGoogle } from "@/features/auth/google";
import { useLinkGoogleMutation, useLogoutMutation, useProfileQuery } from "@/features/auth/hooks";
import { CheckForUpdates } from "@/features/updates/app-updates";
import { useAuth } from "@/providers/auth-provider";

export function AccountScreen() {
  const { session } = useAuth();
  const profile = useProfileQuery();
  const linkGoogle = useLinkGoogleMutation();
  const logout = useLogoutMutation();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const requestInFlight = useRef(false);
  const user = profile.data?.user ?? session.user;
  if (!user) return null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" hidden={false} />
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          style={styles.back}
          accessibilityRole="button"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/workspace")
          }
        >
          <ArrowLeft size={20} color={colors.accent} />
          <Text style={styles.backLabel}>Back</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.heading}>
          My account
        </Text>
        <View style={styles.card}>
          <Text style={styles.label}>MANAGER</Text>
          <Text style={styles.username}>{user.username}</Text>
          <Text style={styles.email}>{user.email}</Text>
          <View style={styles.statusRow}>
            {profile.isFetching ? (
              <HashLoader
                size={20}
                color={theme.colors.accent}
                accessible={false}
              />
            ) : null}
            <Text accessibilityLiveRegion="polite" style={styles.copy}>
              {profile.isFetching
                ? "Checking your profile…"
                : profile.isError
                  ? "Profile refresh unavailable"
                  : "Signed in"}
            </Text>
          </View>
        </View>
        {profile.error ? (
          <>
            <Text accessibilityRole="alert" style={styles.error}>
              {profile.error.message}
            </Text>
            <ActionButton
              variant="secondary"
              disabled={busy}
              loading={profile.isFetching}
              onPress={() => {
                void profile.refetch();
              }}
            >
              Retry profile
            </ActionButton>
          </>
        ) : null}
        <ActionButton onPress={() => router.push("/fantasy-invite")}>
          Join a private league
        </ActionButton>
        <ActionButton
          variant="secondary"
          onPress={() => router.push("/leagues")}
        >
          Manage organizer leagues
        </ActionButton>
        {supportsGoogle && profile.data && (
          profile.data.googleLinked ? (
            <Text style={styles.copy}>Google account linked</Text>
          ) : (
            <ActionButton
              variant="secondary"
              loading={linkGoogle.isPending}
              disabled={busy}
              onPress={async () => {
                setMessage("");
                try {
                  if (await linkGoogle.mutateAsync()) await profile.refetch();
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "Could not link Google.");
                } finally {
                  linkGoogle.reset();
                }
              }}
            >
              Link Google account
            </ActionButton>
          )
        )}
        <CheckForUpdates />
        {message ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {message}
          </Text>
        ) : null}
        <ActionButton
          variant="secondary"
          loading={busy}
          disabled={linkGoogle.isPending}
          onPress={async () => {
            if (requestInFlight.current) return;
            requestInFlight.current = true;
            setBusy(true);
            setMessage("");
            try {
              await logout.mutateAsync();
            } catch (error) {
              setMessage(
                error instanceof Error
                  ? error.message
                  : "Could not sign out. Please try again.",
              );
            } finally {
              requestInFlight.current = false;
              logout.reset();
              setBusy(false);
            }
          }}
        >
          {busy ? "Signing out…" : "Log out"}
        </ActionButton>
      </ScrollView>
    </SafeAreaView>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 16,
    maxWidth: theme.size.contentMaxWidth,
    width: "100%",
    alignSelf: "center",
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    alignSelf: "flex-start",
  },
  backLabel: {
    fontFamily: fonts.label,
    fontSize: 16,
    color: colors.accent,
  },
  heading: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 46,
    color: colors.text,
  },
  copy: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textMuted,
  },
  card: {
    backgroundColor: colors.surface,
    padding: 24,
    gap: 12,
    borderRadius: 14,
    borderColor: colors.border,
    borderWidth: 2,
    borderBottomWidth: 5,
  },
  label: {
    fontFamily: fonts.label,
    fontSize: 12,
    letterSpacing: 2,
    color: colors.accent,
  },
  username: { fontFamily: fonts.display, fontSize: 30, color: colors.text },
  email: { fontFamily: fonts.body, fontSize: 17, color: colors.text },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 4,
  },
  error: {
    fontFamily: fonts.label,
    fontSize: 14,
    lineHeight: 21,
    color: colors.warning,
  },
});
