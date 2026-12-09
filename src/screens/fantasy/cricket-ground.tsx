import { LeagueChips } from "@/screens/shared/ui";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";
import { formatPoints } from "@/features/fantasy/format";
import type { SquadPick } from "@/features/fantasy/types";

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
      <Image
        source={require("@/assets/illustrations/jersey.svg")}
        tintColor={kitColor(team ?? "")}
        contentFit="contain"
        style={{ width: 62, height: 60 }}
      />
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
}: {
  player: GroundPlayer;
  onSelect: (player: GroundPlayer) => void;
}) {
  const team = player.teamCode ?? "";
  const color = kitColor(team);
  const badge = player.isCaptain ? "C" : player.isViceCaptain ? "VC" : "";
  const detail =
    player.points === undefined
      ? (player.priceLabel ?? team)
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
        detail,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() => onSelect(player)}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={styles.kit}>
        <Image
          source={require("@/assets/illustrations/jersey.svg")}
          tintColor={color}
          contentFit="contain"
          style={styles.image}
        />
        <Text style={styles.kitMark}>{player.role ?? "XI"}</Text>
        {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      </View>
      <Text numberOfLines={1} style={styles.name}>
        {player.playerName}
      </Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
    </Pressable>
  );
}

export function CricketGround({
  players,
  onSelect,
}: {
  players: GroundPlayer[];
  onSelect: (player: GroundPlayer) => void;
}) {
  const [view, setView] = useState("pitch");
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const starters = sorted.filter((p) => p.isStarting);
  const bench = sorted.filter((p) => !p.isStarting);
  function tiles(group: GroundPlayer[]) {
    return (
      <View style={styles.row}>
        {group.map((p) => (
          <PlayerTile
            key={p.tournamentPlayerId}
            player={p}
            onSelect={onSelect}
          />
        ))}
      </View>
    );
  }
  const other = starters.filter(
    (p) => !roles.some(([role]) => role === p.role),
  );
  return (
    <View style={{ gap: 8 }}>
      <LeagueChips
        selected={view}
        onSelect={setView}
        items={[
          { id: "pitch", name: "Pitch" },
          { id: "list", name: "List" },
        ]}
      />
      {view === "list" ? (
        <View style={styles.bench}>
          {[starters, bench].map((group, index) => (
            <View key={index}>
              <Text style={styles.title}>
                {index === 0 ? "Starting lineup" : "Substitutes"}
              </Text>
              {group.map((p) => (
                <Pressable
                  key={p.tournamentPlayerId}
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
        <View style={styles.board}>
          <View style={styles.grass}>
            <View pointerEvents="none" style={styles.boundary} />
            <View pointerEvents="none" style={styles.wicket}>
              <View style={styles.crease} />
              <View style={styles.crease} />
            </View>
            <Text accessibilityRole="header" style={styles.title}>
              {starters.length === 11 ? "Playing XI" : "Starting lineup"}
            </Text>
            {roles.map(([role, label]) => {
              const group = starters.filter((p) => p.role === role);
              return group.length ? (
                <View key={role}>
                  <Text style={styles.role}>{label}</Text>
                  {tiles(group)}
                </View>
              ) : null;
            })}
            {other.length ? tiles(other) : null}
          </View>
          <View style={styles.bench}>
            <Text accessibilityRole="header" style={styles.title}>
              Substitutes
            </Text>
            {bench.length ? (
              tiles(bench)
            ) : (
              <Text style={styles.detail}>No substitutes in this squad.</Text>
            )}
          </View>
        </View>
      )}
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
  board: { borderRadius: 19, overflow: "hidden", backgroundColor: colors.deep },
  grass: {
    padding: 10,
    gap: 8,
    backgroundColor: "#205F48",
    overflow: "hidden",
  },
  boundary: {
    position: "absolute",
    top: "4%",
    bottom: "3%",
    left: "1%",
    right: "1%",
    borderRadius: 999,
    backgroundColor: "#296F50",
    borderWidth: 2,
    borderColor: "#53906F",
  },
  wicket: {
    position: "absolute",
    top: "38%",
    height: "26%",
    width: "15%",
    left: "42.5%",
    backgroundColor: "#8E8454",
    justifyContent: "space-between",
    paddingVertical: 8,
    opacity: 0.7,
  },
  crease: { height: 2, backgroundColor: "#F1E9C7" },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 23 },
  role: {
    color: "#EDF5DA",
    textAlign: "center",
    fontFamily: fonts.label,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    rowGap: 6,
  },
  tile: {
    width: "25%",
    minHeight: 55,
    alignItems: "center",
    paddingHorizontal: 2,
    paddingTop: 4,
  },
  pressed: { opacity: 0.7 },
  kit: {
    alignItems: "center",
    justifyContent: "center",
    width: 45,
    height: 36,
  },
  image: { width: 42, height: 36 },
  kitMark: {
    position: "absolute",
    color: colors.ink,
    fontFamily: fonts.display,
    fontSize: 12,
  },
  badge: {
    position: "absolute",
    right: -7,
    top: -3,
    backgroundColor: colors.warning,
    color: colors.ink,
    fontSize: 11,
    fontFamily: fonts.label,
    paddingHorizontal: 4,
    borderRadius: 7,
  },
  name: {
    maxWidth: "100%",
    backgroundColor: colors.deep,
    color: colors.text,
    fontFamily: fonts.label,
    fontSize: 12,
    paddingHorizontal: 4,
    borderRadius: 3,
  },
  detail: {
    color: "#D9EAD7",
    fontSize: 12,
    fontFamily: fonts.body,
    textAlign: "center",
  },
  bench: {
    padding: 12,
    gap: 8,
    borderTopWidth: 2,
    borderTopColor: colors.accentMuted,
  },
});
