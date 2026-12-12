import { Stack } from "expo-router/stack";

import { theme } from "@/constants/theme";
import { useStackAnimation } from "@/screens/shared/use-stack-animation";

export const unstable_settings = { anchor: "index" };

export default function FantasySetupLayout() {
  const animation = useStackAnimation();
  return (
    <Stack screenOptions={{
      animation,
      headerStyle: { backgroundColor: theme.colors.deep },
      headerTintColor: theme.colors.text,
      contentStyle: { backgroundColor: theme.colors.background },
    }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: "Setup" }} />
      <Stack.Screen name="player-pool" options={{ title: "Player pool" }} />
    </Stack>
  );
}
