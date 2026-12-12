import { router } from "expo-router";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  KeyRound,
  Shirt,
  Trophy,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { theme } from "@/constants/theme";
import { useSpectatorSelection } from "@/features/leagues/spectator-selection";
import { useSpectatorTournament } from "@/features/leagues/spectator";
import { CricketKit } from "@/screens/fantasy/cricket-artwork";
import { usePullRefresh } from "@/screens/fantasy/use-pull-refresh";
import { QueryState } from "./query-state";

const { colors, fonts } = theme;
const steps = [
  {
    icon: Shirt,
    title: "Build your squad",
    copy: "Pick players from the teams in your tournament.",
  },
  {
    icon: Crown,
    title: "Name a captain",
    copy: "Choose your starters and captain before the match goes live.",
  },
  {
    icon: Trophy,
    title: "Climb the standings",
    copy: "Earn points from real performances and compete with friends.",
  },
];

function TournamentList({
  directory,
  close,
}: {
  directory: ReturnType<typeof useSpectatorTournament>;
  close?: () => void;
}) {
  const { tournament, tournaments, query, select } = directory;
  return (
    <View style={styles.list}>
      {tournaments.map((item) => {
        const active = tournament?.id === item.id;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Select ${item.name}, ${item.season}, ${item.leagueName}`}
            onPress={() => {
              select(item.id);
              close?.();
            }}
            style={({ pressed }) => [
              styles.option,
              active && styles.active,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.badge}>
              <Trophy size={24} color={colors.accent} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.name}>
                {item.name} · {item.season}
              </Text>
              <Text style={styles.body}>{item.leagueName}</Text>
            </View>
            {active ? (
              <Check size={22} color={colors.accent} />
            ) : (
              <View style={styles.arrow}>
                <ArrowRight size={19} color={colors.ink} />
              </View>
            )}
          </Pressable>
        );
      })}
      {(!tournaments.length || query.error) && (
        <QueryState
          loading={query.isLoading}
          error={query.error}
          empty={
            query.data
              ? "No published tournaments yet. Pull down to refresh."
              : "Waiting for a connection."
          }
          retry={() => void query.refetch()}
        />
      )}
      {query.hasNextPage && (
        <ActionButton
          variant="secondary"
          loading={query.isFetchingNextPage}
          onPress={() => void query.fetchNextPage({ cancelRefetch: false })}
        >
          More tournaments
        </ActionButton>
      )}
    </View>
  );
}

export function TournamentStart({ matches = false }: { matches?: boolean }) {
  const directory = useSpectatorTournament();
  const { width, fontScale } = useWindowDimensions();
  const showArtwork =
    Math.min(width, theme.size.contentMaxWidth) / fontScale >= 350;
  const refresh = usePullRefresh(() => directory.query.refetch());
  const savedId = useSpectatorSelection((state) => state.id);
  const { query, tournament } = directory;
  const { fetchNextPage, hasNextPage, isFetching, isSuccess } = query;

  useEffect(() => {
    if (!savedId || tournament || !isSuccess || isFetching) return;
    if (hasNextPage) {
      void fetchNextPage({ cancelRefetch: false });
    } else {
      const current = useSpectatorSelection.getState();
      if (current.id === savedId) current.select(null);
    }
  }, [savedId, tournament, isSuccess, isFetching, hasNextPage, fetchNextPage]);

  if (savedId && !query.isError && !query.isPaused) {
    return (
      <View style={styles.page}>
        <QueryState loading />
      </View>
    );
  }
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl {...refresh} tintColor={colors.accent} />}
    >
      <View style={styles.intro}>
        <View style={styles.flex}>
          <Text style={styles.eyebrow}>
            {matches ? "MATCHES" : "FANTASY CRICKET"}
          </Text>
          <Text accessibilityRole="header" style={styles.headline}>
            Choose a{"\n"}tournament
          </Text>
        </View>
        {showArtwork && (
          <View accessible={false} pointerEvents="none" style={styles.art}>
            <View style={styles.backKit}>
              <CricketKit size={83} color="#648CFF" />
            </View>
            <View style={styles.frontKit}>
              <CricketKit size={96} color={colors.accent} />
            </View>
          </View>
        )}
      </View>
      <Text style={styles.lead}>
        {matches
          ? "Pick a tournament to see its fixtures, live scorecards and results."
          : "Select a tournament to play fantasy and follow its matches. You can switch anytime."}
      </Text>
      <TournamentList directory={directory} />
      {!matches && (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/fantasy-invite")}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <KeyRound color={colors.accent} size={18} />
            <Text style={styles.linkText}>
              Join a private league with a code
            </Text>
            <ChevronRight size={18} color={colors.accent} />
          </Pressable>
          <View style={styles.guide}>
            <Text accessibilityRole="header" style={styles.heading}>
              How fantasy works
            </Text>
            {steps.map(({ icon: Icon, title, copy }) => (
              <View key={title} style={styles.step}>
                <View style={styles.stepIcon}>
                  <Icon size={20} color={colors.accent} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.stepTitle}>{title}</Text>
                  <Text style={styles.body}>{copy}</Text>
                </View>
              </View>
            ))}
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push("/leagues")}
              style={styles.link}
            >
              <Text style={styles.body}>Manage organizer leagues</Text>
              <ChevronRight size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

export function TournamentPicker() {
  const directory = useSpectatorTournament();
  const { tournament } = directory;
  if (!tournament) return null;
  return <SelectedTournament directory={directory} tournament={tournament} />;
}

function SelectedTournament({
  directory,
  tournament,
}: {
  directory: ReturnType<typeof useSpectatorTournament>;
  tournament: NonNullable<
    ReturnType<typeof useSpectatorTournament>["tournament"]
  >;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change tournament, ${tournament.name}, ${tournament.season}`}
        style={({ pressed }) => [styles.picker, pressed && styles.pressed]}
        onPress={() => {
          setOpen(true);
          void directory.query.refetch({ cancelRefetch: false });
        }}
      >
        <Trophy color={colors.accent} size={19} />
        <Text numberOfLines={2} style={styles.current}>
          {tournament.name} · {tournament.season}
        </Text>
        <Text style={styles.change}>Change</Text>
        <ChevronDown size={17} color={colors.accent} />
      </Pressable>
      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Choose a tournament"
        description="Your choice applies to Fantasy and Matches."
      >
        <TournamentList directory={directory} close={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 28 },
  flex: { flex: 1 },
  intro: { flexDirection: "row", alignItems: "center", gap: 4 },
  eyebrow: {
    color: colors.accent,
    fontFamily: fonts.label,
    fontSize: 12,
    letterSpacing: 1.6,
    marginBottom: 8,
  },
  headline: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 42,
    lineHeight: 44,
  },
  art: { width: "35%", height: 116 },
  backKit: {
    position: "absolute",
    top: 0,
    right: 0,
    transform: [{ rotate: "15deg" }],
  },
  frontKit: {
    position: "absolute",
    bottom: 0,
    right: 26,
    transform: [{ rotate: "-13deg" }],
  },
  lead: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: colors.textMuted,
    marginTop: 12,
    marginBottom: 22,
  },
  list: { gap: 12 },
  option: {
    backgroundColor: "#234632",
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  pressed: { opacity: 0.7 },
  active: { borderColor: colors.accent },
  badge: { backgroundColor: colors.deep, borderRadius: 14, padding: 12 },
  arrow: { padding: 8, borderRadius: 20, backgroundColor: colors.accent },
  name: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 24,
    marginBottom: 2,
  },
  body: {
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minHeight: 52,
    marginTop: 6,
  },
  linkText: {
    color: colors.accent,
    fontFamily: fonts.label,
    fontSize: 15,
    flex: 1,
  },
  guide: {
    borderTopWidth: 1,
    borderColor: colors.surface,
    paddingTop: 21,
    marginTop: 10,
    gap: 18,
  },
  heading: { color: colors.text, fontFamily: fonts.display, fontSize: 27 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 14 },
  stepIcon: { padding: 10, borderRadius: 13, backgroundColor: "#213F2E" },
  stepTitle: {
    fontFamily: fonts.label,
    color: colors.text,
    fontSize: 17,
    marginBottom: 3,
  },
  picker: {
    marginHorizontal: 18,
    marginVertical: 6,
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#213F2E",
    gap: 8,
  },
  current: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.label,
    fontSize: 17,
  },
  change: { color: colors.accent, fontFamily: fonts.label, fontSize: 14 },
});
