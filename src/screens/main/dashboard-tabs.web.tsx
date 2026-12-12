import { theme } from "@/constants/theme";
import { DashboardIcon, type IconName } from "@/screens/shared/icon";
import { Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const tabs: { route: string; label: string; icon: IconName }[] = [
  { route: "home", label: "Fantasy", icon: "home" },
  { route: "matches", label: "Matches", icon: "matches" },
];

export function DashboardTabs() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        lazy: true,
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
                color={typeof color === "string" ? color : theme.colors.footer}
                size={22}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
