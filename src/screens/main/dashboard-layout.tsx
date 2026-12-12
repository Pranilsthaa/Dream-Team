import { theme } from "@/constants/theme";
import { useLeagues } from "@/features/leagues/hooks";
import { useAuth } from "@/providers/auth-provider";
import { DashboardIcon, type IconName } from "@/screens/shared/icon";
import { TournamentPicker } from "@/screens/shared/tournament-picker";
import { router } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { StatusBar } from "expo-status-bar";
import { ClipboardList } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const tabs: { route: string; label: string; icon: IconName }[] = [
  { route: "home", label: "Fantasy", icon: "home" },
  { route: "matches", label: "Matches", icon: "matches" },
];

export function DashboardLayout() {
  const { top, bottom } = useSafeAreaInsets();
  const { session } = useAuth();
  const leagues = useLeagues();
  const managesLeague = leagues.data?.pages.some(
    (page) => page.data.length > 0,
  );
  const username = session.user?.username ?? "Captain";
  return (
    <View style={[styles.outer, { paddingTop: top }]}>
      <StatusBar style="light" hidden={false} />
      <View style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brand}>
            DREAM<Text style={styles.highlight}> TEAM</Text>
          </Text>
          {managesLeague ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Match Manager"
              onPress={() => router.navigate("/manage-matches")}
              style={styles.bell}
            >
              <ClipboardList color={theme.colors.accent} size={22} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open account for ${username}`}
            onPress={() => router.push("/account")}
            style={styles.profile}
          >
            <Text numberOfLines={1} style={styles.name}>
              {username}
            </Text>
            <View style={styles.avatar}>
              <Text style={styles.initial}>
                {username.slice(0, 1).toUpperCase()}
              </Text>
            </View>
          </Pressable>
        </View>
        <TournamentPicker />
        <Tabs
          screenOptions={{
            headerShown: false,
            animation: "none",
            sceneStyle: { backgroundColor: theme.colors.background },
            tabBarActiveTintColor: theme.colors.accent,
            tabBarInactiveTintColor: theme.colors.textMuted,
            tabBarStyle: {
              backgroundColor: theme.colors.deep,
              height: 64 + bottom,
              borderTopWidth: 1,
              borderTopColor: theme.colors.border,
            },
            tabBarLabelStyle: { fontFamily: theme.fonts.label, fontSize: 13 },
            tabBarItemStyle: { paddingTop: 4, paddingBottom: 5 },
          }}
        >
          {tabs.map((tab) => (
            <Tabs.Screen
              key={tab.route}
              name={tab.route}
              options={{
                title: tab.label,
                tabBarIcon: ({ color }) => (
                  <DashboardIcon
                    name={tab.icon}
                    color={
                      typeof color === "string" ? color : theme.colors.footer
                    }
                    size={22}
                  />
                ),
              }}
            />
          ))}
        </Tabs>
      </View>
    </View>
  );
}
const { colors, fonts } = theme;
const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: colors.background },
  page: {
    flex: 1,
    width: "100%",
    maxWidth: theme.size.contentMaxWidth,
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    minHeight: 62,
  },
  brand: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 23,
    color: colors.text,
    letterSpacing: 0.7,
  },
  highlight: { color: colors.accent },
  profile: {
    maxWidth: "48%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  name: {
    flexShrink: 1,
    fontFamily: fonts.label,
    fontSize: 15,
    color: colors.text,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accent,
  },
  initial: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  bell: {
    width: 44,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
