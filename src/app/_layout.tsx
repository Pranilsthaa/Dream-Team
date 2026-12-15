import { TrueSheetProvider } from "@lodev09/react-native-true-sheet";
import { useFonts } from "expo-font";
import { Stack } from "expo-router/stack";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SessionGate } from "@/components/session-gate";
import { theme } from "@/constants/theme";
import { AppUpdates } from "@/features/updates/app-updates";
import { AppToaster } from "@/lib/sonner";
import { AuthProvider, useAuth } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import { useStackAnimation } from "@/screens/shared/use-stack-animation";

SplashScreen.setOptions({
  fade: true,
});
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BarlowMedium: require("@/assets/fonts/Barlow-Medium.ttf"),
    BarlowSemiBold: require("@/assets/fonts/Barlow-SemiBold.ttf"),
    BarlowCondensedExtraBoldItalic: require("@/assets/fonts/BarlowCondensed-ExtraBoldItalic.ttf"),
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;
  if (error) throw error;
  return (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <SafeAreaProvider>
        <KeyboardProvider>
          <QueryProvider>
            <AuthProvider>
              <StatusBar style="light" />
              <TrueSheetProvider>
                <AppUpdates>
                  <AuthNavigator />
                </AppUpdates>
                <AppToaster />
              </TrueSheetProvider>
            </AuthProvider>
          </QueryProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const secondaryHeader = {
  headerShown: true,
  headerStyle: { backgroundColor: theme.colors.deep },
  headerTintColor: theme.colors.text,
};

function AuthNavigator() {
  const animation = useStackAnimation();
  const { session } = useAuth();
  if (session.status === "restoring" || session.status === "restore-error")
    return <SessionGate />;
  return (
    <Stack
      screenOptions={{
        animation,
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Protected
        guard={session.status === "signed-out"}
        redirectTo="/workspace"
      >
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={session.status === "signed-in"} redirectTo="/">
        <Stack.Screen name="(main)" />
        <Stack.Screen name="match-points" options={{ ...secondaryHeader, title: "Points" }} />
        <Stack.Screen name="pick-team" options={{ ...secondaryHeader, title: "Pick Team" }} />
        <Stack.Screen name="transfers" options={{ ...secondaryHeader, title: "Transfers" }} />
        <Stack.Screen
          name="squad"
          options={{ ...secondaryHeader, title: "My squad" }}
        />
        <Stack.Screen
          name="leagues"
          options={{ ...secondaryHeader, title: "Organizer leagues" }}
        />
        <Stack.Screen name="fantasy-general-standings" options={{ ...secondaryHeader, title: "Overall standings" }} />
        <Stack.Screen
          name="fantasy-group"
          options={{ ...secondaryHeader, title: "Private league" }}
        />
        <Stack.Screen name="account" />
        <Stack.Screen name="workspace" options={{ animation: "none" }} />
        <Stack.Screen name="manage-matches" />
        <Stack.Screen name="tournament-team" />
        <Stack.Screen name="score-match" />
        <Stack.Screen
          name="match-scorecard"
          options={{ ...secondaryHeader, title: "Scorecard" }}
        />
      </Stack.Protected>
      <Stack.Screen name="fantasy-invite" options={{ ...secondaryHeader, title: "Join league" }} />
    </Stack>
  );
}
