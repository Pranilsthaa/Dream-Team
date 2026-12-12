import { NativeTabs } from "expo-router/native-tabs";

import { theme } from "@/constants/theme";

const { colors, fonts } = theme;
const contentStyle = { backgroundColor: colors.background };

export function DashboardTabs() {
  return (
    <NativeTabs
      backBehavior="initialRoute"
      backgroundColor={colors.deep}
      disableTransparentOnScrollEdge
      tintColor={colors.accent}
      iconColor={{ default: colors.textMuted, selected: colors.accent }}
      indicatorColor={colors.surface}
      labelStyle={{
        default: {
          color: colors.textMuted,
          fontFamily: fonts.label,
          fontSize: 13,
        },
        selected: {
          color: colors.accent,
          fontFamily: fonts.label,
          fontSize: 13,
        },
      }}
    >
      <NativeTabs.Trigger name="home" contentStyle={contentStyle}>
        <NativeTabs.Trigger.Icon sf="house.fill" md="home" />
        <NativeTabs.Trigger.Label>Fantasy</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="matches" contentStyle={contentStyle}>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        <NativeTabs.Trigger.Label>Matches</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
