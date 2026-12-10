import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { theme } from "@/constants/theme";
import { formatPoints } from "@/features/fantasy/format";
import type { SquadPick } from "@/features/fantasy/types";

import { CricketKit, CricketOutfield } from "./cricket-artwork";

export type GroundPlayer = Pick<
  SquadPick,
  | "tournamentPlayerId"
  | "playerName"
  | "isStarting"
  | "isCaptain"
  | "isViceCaptain"
  | "slot"
> & {
  role?: string;
  teamCode?: string;
  points?: string;
  priceLabel?: string;
  opponent?: string | null;
};

const roles = [
  ["WK", "Wicketkeepers"],
  ["BAT", "Batters"],
  ["AR", "All-rounders"],
  ["BWL", "Bowlers"],
] as const;
const kits = ["#F1CC73", "#8DD5FC", "#F3A39B", "#DBB8FB", "#94E2C2"];

function kitColor(team: string) {
  return kits[
    Array.from(team).reduce((sum, char) => sum + char.charCodeAt(0), 0) %
      kits.length
  ];
}

export function PlayerIdentity({
  name,
  team,
  role,
  detail,
}: {
  name: string;
  team?: string;
  role?: string;
  detail?: string;
}) {
  return (
    <View style={styles.identity}>
      <CricketKit color={kitColor(team ?? "")} size={66} />
      <View style={{ flex: 1 }}>
        <Text style={styles.roleLabel}>
          {[role, team].filter(Boolean).join(" · ")}
        </Text>
        <Text style={styles.title}>{name}</Text>
        {detail ? <Text style={styles.roleLabel}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function PlayerTile({
  player,
  onSelect,
  fiveAcross,
  showPrice,
}: {
  player: GroundPlayer;
  onSelect: (player: GroundPlayer) => void;
  fiveAcross: boolean;
  showPrice: boolean;
}) {
  const team = player.teamCode ?? "";
  const color = kitColor(team);
  const badge = player.isCaptain ? "C" : player.isViceCaptain ? "VC" : "";
  const detail =
    player.points === undefined
      ? player.opponent === undefined
        ? (showPrice ? team : player.priceLabel ?? team)
        : player.opponent ? `vs ${player.opponent}` : "—"
      : formatPoints(player.points) + " pts";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        player.playerName,
        player.role,
        team,
        player.isCaptain
          ? "Captain"
          : player.isViceCaptain
            ? "Vice-captain"
            : "",
        showPrice ? player.priceLabel : undefined,
        detail,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => onSelect(player)}
      style={({ pressed }) => [styles.tile, fiveAcross && styles.fiveAcross, pressed && styles.pressed]}
    >
      <View style={styles.playerCard}>
        {showPrice && player.priceLabel ? (
          <Text numberOfLines={1} style={styles.kitPrice}>{player.priceLabel}</Text>
        ) : null}
        <View style={styles.kit}>
          <CricketKit color={color} size={42} />
          {team ? <Text style={styles.kitMark}>{team}</Text> : null}
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
        </View>
        <Text numberOfLines={1} style={styles.name}>
          {player.playerName}
        </Text>
        <Text numberOfLines={1} style={styles.infoStrip}>
          {detail || player.role || "—"}
        </Text>
      </View>
    </Pressable>
  );
}

export function CricketGround({
  players,
  onSelect,
  showPrice = false,
  squadView = false,
}: {
  players: GroundPlayer[];
  onSelect: (player: GroundPlayer) => void;
  showPrice?: boolean;
  squadView?: boolean;
}) {
  const [view, setView] = useState<"Pitch" | "List">("Pitch");
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const starters = sorted.filter((p) => p.isStarting);
  const bench = sorted.filter((p) => !p.isStarting);
  function tiles(group: GroundPlayer[]) {
    return (
      <View style={styles.row}>
        {group.map((p) => (
          <PlayerTile
            key={p.slot}
            player={p}
            onSelect={onSelect}
            fiveAcross={group.length >= 5}
            showPrice={showPrice}
          />
        ))}
      </View>
    );
  }
  const fieldPlayers = squadView ? sorted : starters;
  const other = fieldPlayers.filter(
    (p) => !roles.some(([role]) => role === p.role),
  );
  return (
    <View style={{ gap: 5 }}>
      <View accessibilityRole="tablist" style={styles.viewTabs}>
        {(["Pitch", "List"] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === option }}
            onPress={() => setView(option)}
            style={[styles.viewTab, view === option && styles.activeViewTab]}
          >
            <Text style={[styles.viewLabel, view === option && styles.activeViewLabel]}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
      {view === "List" ? (
        <View style={styles.bench}>
          {(squadView ? [sorted] : [starters, bench]).map((group, index) => (
            <View key={index}>
              <Text style={styles.title}>
                {squadView ? "Squad" : index === 0 ? "Starting lineup" : "Substitutes"}
              </Text>
              {group.map((p) => (
                <Pressable
                  key={p.slot}
                  accessibilityRole="button"
                  onPress={() => onSelect(p)}
                  style={{
                    minHeight: 48,
                    justifyContent: "center",
                    borderBottomWidth: 1,
                    borderColor: colors.surface,
                  }}
                >
                  <Text style={{ color: colors.text, fontFamily: fonts.label }}>
                    {p.playerName}
                    {p.isCaptain ? " · C" : p.isViceCaptain ? " · VC" : ""}
                  </Text>
                  <Text style={{ color: colors.textMuted }}>
                    {[
                      p.teamCode,
                      p.role,
                      p.priceLabel,
                      p.opponent ? `vs ${p.opponent}` : undefined,
                      p.points === undefined
                        ? ""
                        : formatPoints(p.points) + " pts",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <PitchBoard
          startingSize={starters.length}
          title={squadView ? "Squad" : undefined}
          bench={
            squadView ? undefined : bench.length ? (
              tiles(bench)
            ) : (
              <Text style={styles.detail}>No substitutes in this squad.</Text>
            )
          }
        >
          {roles.map(([role, label]) => {
            const group = fieldPlayers.filter((p) => p.role === role);
            return group.length ? (
              <View key={role}>
                <Text style={styles.role}>{label}</Text>
                {tiles(group)}
              </View>
            ) : null;
          })}
          {other.length ? tiles(other) : null}
        </PitchBoard>
      )}
    </View>
  );
}

function PitchBoard({
  startingSize,
  children,
  title,
  bench,
}: {
  startingSize: number;
  children: ReactNode;
  title?: string;
  bench?: ReactNode;
}) {
  return (
    <View style={styles.board}>
      <View style={styles.grass}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <CricketOutfield />
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          {title ?? (startingSize === 11 ? "Playing XI" : "Starting lineup")}
        </Text>
        {children}
      </View>
      {bench ? (
        <View style={styles.bench}>
          <Text accessibilityRole="header" style={styles.title}>Substitutes</Text>
          {bench}
        </View>
      ) : null}
    </View>
  );
}

const placeholderPulse = { from: { opacity: 0.55 }, to: { opacity: 0.9 } };

function PlaceholderRow({ count }: { count: number }) {
  return (
    <View style={styles.row}>
      {Array.from({ length: count }, (_, slot) => (
        <View key={slot} style={[styles.tile, count >= 5 && styles.fiveAcross]}>
          <View style={[styles.playerCard, styles.emptyCard]}>
            <View style={styles.kit} />
            <Animated.View
              style={[
                styles.emptyPlate,
                {
                  animationName: placeholderPulse,
                  animationDuration: 1050,
                  animationDirection: "alternate",
                  animationTimingFunction: "ease-in-out",
                  animationIterationCount: "infinite",
                },
              ]}
            >
              <View style={styles.nameLine} />
              <View style={styles.infoLine} />
            </Animated.View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function LineupPlaceholder({
  startingSize = 11,
  squadSize = 15,
  loadingHeader = false,
}: {
  startingSize?: number;
  squadSize?: number;
  loadingHeader?: boolean;
}) {
  // Reserve one keeper slot, then distribute the remaining silhouettes across the three outfield roles.
  const outfield = Math.max(0, startingSize - 1);
  const counts = [
    Math.min(1, startingSize),
    ...[0, 1, 2].map(
      (i) => Math.floor(outfield / 3) + Number(i < outfield % 3),
    ),
  ];
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading lineup"
      accessibilityState={{ busy: true }}
    >
      {loadingHeader ? (
        <View style={styles.pendingHeader}>
          <View style={styles.headerLine} />
        </View>
      ) : null}
      <View style={[styles.viewTabs, styles.pendingTabs]}>
        <View style={styles.tabSlot} />
        <View style={styles.tabSlot} />
      </View>
      <PitchBoard
        startingSize={startingSize}
        bench={<PlaceholderRow count={Math.max(0, squadSize - startingSize)} />}
      >
        {counts.map((count, i) =>
          count > 0 ? (
            <View key={roles[i][0]}>
              <Text style={styles.role}>{roles[i][1]}</Text>
              <PlaceholderRow count={count} />
            </View>
          ) : null,
        )}
      </PitchBoard>
    </View>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  identity: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 16,
    backgroundColor: colors.surface,
    borderRadius: 14,
  },
  roleLabel: { color: colors.textMuted, fontFamily: fonts.label },
  board: {
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#507755",
    backgroundColor: colors.deep,
  },
  grass: {
    paddingHorizontal: 7,
    paddingVertical: 6,
    gap: 4,
    backgroundColor: "#18432F",
    overflow: "hidden",
  },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 19, textAlign: "center" },
  role: {
    alignSelf: "center",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 0,
    borderRadius: 8,
    backgroundColor: "#143E2B",
    color: "#EDF5DA",
    textAlign: "center",
    fontFamily: fonts.label,
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    rowGap: 3,
  },
  tile: {
    width: "25%",
    minWidth: 48,
    alignItems: "center",
    paddingHorizontal: 2,
    paddingTop: 2,
  },
  fiveAcross: { width: "20%" },
  pressed: { opacity: 0.7 },
  kit: {
    alignItems: "center",
    justifyContent: "center",
    height: 43,
    backgroundColor: "#174E38",
  },
  kitPrice: {
    color: colors.text,
    fontFamily: fonts.label,
    fontSize: 12,
    textAlign: "center",
  },
  kitMark: {
    position: "absolute",
    top: 21,
    color: "#122820",
    fontFamily: fonts.display,
    fontSize: 11,
  },
  badge: {
    position: "absolute",
    right: 3,
    top: 3,
    backgroundColor: colors.warning,
    color: colors.ink,
    fontSize: 10,
    fontFamily: fonts.label,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  playerCard: {
    width: "100%",
    maxWidth: 94,
    overflow: "hidden",
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#6B9573",
    backgroundColor: "#174E38",
  },
  name: {
    textAlign: "center",
    paddingHorizontal: 3,
    paddingVertical: 0,
    backgroundColor: "#F0F3DF",
    color: colors.ink,
    fontFamily: fonts.label,
    fontSize: 13,
    lineHeight: 17,
  },
  infoStrip: {
    textAlign: "center",
    backgroundColor: "#0D2D21",
    color: colors.accent,
    paddingVertical: 0,
    fontFamily: fonts.label,
    fontSize: 12,
    lineHeight: 15,
  },
  emptyCard: { opacity: 0.67 },
  pendingHeader: {
    minHeight: 85,
    justifyContent: "center",
    paddingHorizontal: 14,
    backgroundColor: colors.deep,
    borderRadius: 14,
  },
  headerLine: {
    width: "34%",
    height: 12,
    borderRadius: 4,
    backgroundColor: colors.surface,
  },
  viewTabs: {
    flexDirection: "row",
    gap: 3,
    padding: 2,
    borderRadius: 10,
    backgroundColor: "#244534",
    maxWidth: 160,
    width: "100%",
  },
  viewTab: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  activeViewTab: { backgroundColor: "#102D20" },
  viewLabel: { color: colors.textMuted, fontFamily: fonts.label, fontSize: 13 },
  activeViewLabel: { color: colors.accent },
  pendingTabs: { marginVertical: 5 },
  tabSlot: { flex: 1, height: 38, borderRadius: 8, backgroundColor: colors.surface },
  emptyPlate: {
    height: 32,
    backgroundColor: "#96C9AD",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  nameLine: {
    height: 6,
    width: "72%",
    borderRadius: 2,
    backgroundColor: "#6BAA8E",
  },
  infoLine: {
    height: 5,
    width: "44%",
    borderRadius: 2,
    backgroundColor: "#75B299",
  },
  detail: {
    color: "#D9EAD7",
    fontSize: 12,
    fontFamily: fonts.body,
    textAlign: "center",
  },
  bench: {
    padding: 6,
    gap: 3,
    backgroundColor: "#123B2B",
    borderTopWidth: 1,
    borderTopColor: "#689879",
  },
});
