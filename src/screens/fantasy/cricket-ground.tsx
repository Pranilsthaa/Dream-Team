import { ArrowLeftRight } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  CurvedTransition,
  Easing,
  LinearTransition,
  ReduceMotion,
} from "react-native-reanimated";

import { theme } from "@/constants/theme";
import { formatPoints } from "@/features/fantasy/format";
import type { SquadPick } from "@/features/fantasy/types";

import { CricketKit, CricketOutfield, kitColor } from "./cricket-artwork";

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

const move = Easing.bezier(0.77, 0, 0.175, 1);
const tileTransition = CurvedTransition.duration(280)
  .reduceMotion(ReduceMotion.Never)
  .easingX(Easing.bezier(0.23, 1, 0.32, 1))
  .easingY(move)
  .easingWidth(move)
  .easingHeight(move);
const rowTransition = LinearTransition.duration(240)
  .reduceMotion(ReduceMotion.Never)
  .easing(move);

const roles = [
  ["WK", "Wicketkeepers"],
  ["BAT", "Batters"],
  ["AR", "All-rounders"],
  ["BWL", "Bowlers"],
] as const;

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

type Swap = {
  source: GroundPlayer;
  saving: boolean;
  cancel: () => void;
  showTargets?: (fromStarter: boolean) => void;
};

function swapState(player: GroundPlayer, swap?: Swap) {
  const selected =
    swap?.source.tournamentPlayerId === player.tournamentPlayerId;
  const eligible = !!swap && player.isStarting !== swap.source.isStarting;
  const muted = !!swap && !selected && !eligible;
  return {
    selected,
    eligible,
    muted,
    disabled: muted || swap?.saving,
    hint: selected
      ? "Cancel substitution"
      : eligible
        ? `Swap with ${swap.source.playerName}`
        : undefined,
  };
}

function GroupHeading({ title, swap }: { title: string; swap?: Swap }) {
  if (!swap)
    return (
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
    );
  return (
    <View
      style={styles.swapHeader}
      onLayout={() => {
        if (!swap.saving) swap.showTargets?.(swap.source.isStarting);
      }}
    >
      <ArrowLeftRight size={17} color={colors.accent} />
      <Text
        accessibilityLiveRegion="polite"
        style={styles.swapTitle}
        numberOfLines={1}
      >
        {swap.saving
          ? "Saving substitution…"
          : `Swap with ${swap.source.playerName}`}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel substitution"
        disabled={swap.saving}
        onPress={swap.cancel}
        hitSlop={4}
        style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
      >
        <Text style={styles.cancelLabel}>Cancel</Text>
      </Pressable>
    </View>
  );
}

function PlayerTile({
  player,
  onSelect,
  swap,
  showPrice,
}: {
  player: GroundPlayer;
  onSelect: (player: GroundPlayer) => void;
  swap?: Swap;
  showPrice: boolean;
}) {
  const state = swapState(player, swap);
  const team = player.teamCode ?? "";
  const color = kitColor(team);
  const badge = player.isCaptain ? "C" : player.isViceCaptain ? "VC" : "";
  const detail =
    player.points === undefined
      ? player.opponent === undefined
        ? showPrice
          ? team
          : (player.priceLabel ?? team)
        : player.opponent
          ? `vs ${player.opponent}`
          : "—"
      : formatPoints(player.points) + " pts";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={state.disabled}
      accessibilityState={{
        selected: state.selected,
        disabled: state.disabled,
      }}
      accessibilityHint={state.hint}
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
      style={({ pressed }) => [
        styles.tileButton,
        state.muted && styles.muted,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.playerCard,
          state.eligible && styles.eligibleCard,
          state.selected && styles.selectedCard,
        ]}
      >
        {showPrice && player.priceLabel ? (
          <Text numberOfLines={1} style={styles.kitPrice}>
            {player.priceLabel}
          </Text>
        ) : null}
        <View style={styles.kit}>
          <CricketKit color={color} size={42} />
          {team ? <Text style={styles.kitMark}>{team}</Text> : null}
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
        </View>
        <Text
          numberOfLines={1}
          style={[
            styles.name,
            state.eligible && styles.eligibleName,
            state.selected && styles.selectedName,
          ]}
        >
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
  swap,
  showPrice = false,
  squadView = false,
  animateSwaps = false,
}: {
  players: GroundPlayer[];
  onSelect: (player: GroundPlayer) => void;
  swap?: Swap;
  showPrice?: boolean;
  squadView?: boolean;
  animateSwaps?: boolean;
}) {
  const [view, setView] = useState<"Pitch" | "List">("Pitch");
  const [lastSwap, setLastSwap] = useState<string[]>([]);
  const sorted = [...players].sort((a, b) => a.slot - b.slot);
  const starters = sorted.filter((p) => p.isStarting);
  const bench = sorted.filter((p) => !p.isStarting);

  function selectPlayer(player: GroundPlayer) {
    // Keep both moving cards above the rows they cross.
    if (animateSwaps && swap && swap.source.isStarting !== player.isStarting) {
      setLastSwap([swap.source.tournamentPlayerId, player.tournamentPlayerId]);
    }
    onSelect(player);
  }

  // Keep each player's native view mounted across roles and the bench.
  function tiles(group: GroundPlayer[]) {
    return group.map((p) => (
      <Animated.View
        key={p.tournamentPlayerId}
        layout={animateSwaps ? tileTransition : undefined}
        style={[
          styles.tile,
          group.length >= 5 && styles.fiveAcross,
          lastSwap.includes(p.tournamentPlayerId) && styles.raised,
        ]}
      >
        <PlayerTile
          player={p}
          swap={swap}
          onSelect={selectPlayer}
          showPrice={showPrice}
        />
      </Animated.View>
    ));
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
            <Text
              style={[
                styles.viewLabel,
                view === option && styles.activeViewLabel,
              ]}
            >
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
      {view === "List" ? (
        <View style={styles.bench}>
          {(squadView ? [sorted] : [starters, bench]).flatMap(
            (group, index) => [
              <GroupHeading
                key={`heading-${index}`}
                title={
                  squadView
                    ? "Squad"
                    : index === 0
                      ? "Starting lineup"
                      : "Substitutes"
                }
                swap={
                  swap && swap.source.isStarting !== (index === 0)
                    ? swap
                    : undefined
                }
              />,
              ...group.map((p) => {
                const state = swapState(p, swap);
                return (
                  <Animated.View
                    key={p.tournamentPlayerId}
                    layout={animateSwaps ? rowTransition : undefined}
                    style={
                      lastSwap.includes(p.tournamentPlayerId) && styles.raised
                    }
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: state.selected,
                        disabled: state.disabled,
                      }}
                      accessibilityHint={state.hint}
                      disabled={state.disabled}
                      onPress={() => selectPlayer(p)}
                      style={({ pressed }) => [
                        styles.listRow,
                        state.muted && styles.muted,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.listName,
                          state.eligible && styles.eligibleLabel,
                          state.selected && styles.selectedLabel,
                        ]}
                      >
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
                      {state.eligible ? (
                        <ArrowLeftRight
                          style={styles.swapIcon}
                          size={18}
                          color={colors.accent}
                        />
                      ) : null}
                    </Pressable>
                  </Animated.View>
                );
              }),
            ],
          )}
        </View>
      ) : (
        <PitchBoard
          startingSize={starters.length}
          swap={swap}
          title={squadView ? "Squad" : undefined}
          bench={
            squadView
              ? undefined
              : bench.length
                ? tiles(bench)
                : [
                    <Text key="empty" style={styles.detail}>
                      No substitutes in this squad.
                    </Text>,
                  ]
          }
        >
          {[
            ...roles.flatMap(([role, label]) => {
              const group = fieldPlayers.filter((p) => p.role === role);
              return group.length
                ? [
                    <View key={role} style={styles.fullRow}>
                      <Text style={styles.role}>{label}</Text>
                    </View>,
                    ...tiles(group),
                  ]
                : [];
            }),
            ...tiles(other),
          ]}
        </PitchBoard>
      )}
    </View>
  );
}

function PitchBoard({
  startingSize,
  swap,
  children,
  title,
  bench,
}: {
  startingSize: number;
  swap?: Swap;
  children: ReactNode[];
  title?: string;
  bench?: ReactNode[];
}) {
  // Only the artwork needs the bench boundary. The cards flow in one wrapping row.
  const [grassHeight, setGrassHeight] = useState<number>();
  const items = [...children];
  if (bench) {
    items.push(
      <View
        key="bench"
        style={styles.benchHeading}
        onLayout={({ nativeEvent }) => setGrassHeight(nativeEvent.layout.y)}
      >
        <GroupHeading
          title="Substitutes"
          swap={swap?.source.isStarting ? swap : undefined}
        />
      </View>,
      ...bench,
    );
  }
  return (
    <View style={[styles.board, styles.row]}>
      <View
        pointerEvents="none"
        style={[
          styles.grass,
          { height: bench ? (grassHeight ?? "100%") : "100%" },
        ]}
      >
        <CricketOutfield />
      </View>
      <View style={styles.fullRow}>
        <GroupHeading
          title={
            title ?? (startingSize === 11 ? "Playing XI" : "Starting lineup")
          }
          swap={swap?.source.isStarting ? undefined : swap}
        />
      </View>
      {items}
    </View>
  );
}

const placeholderPulse = { from: { opacity: 0.55 }, to: { opacity: 0.9 } };

function PlaceholderRow({ count }: { count: number }) {
  return (
    <View style={[styles.row, styles.fullRow]}>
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
        bench={[
          <PlaceholderRow
            key="placeholder"
            count={Math.max(0, squadSize - startingSize)}
          />,
        ]}
      >
        {counts.map((count, i) =>
          count > 0 ? (
            <View key={roles[i][0]} style={styles.fullRow}>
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
    backgroundColor: "#123B2B",
    paddingHorizontal: 7,
    paddingVertical: 6,
  },
  grass: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
  },
  fullRow: { width: "100%" },
  benchHeading: {
    width: "100%",
    marginTop: 3,
    borderTopWidth: 1,
    borderTopColor: "#689879",
    paddingTop: 6,
  },
  tileButton: { width: "100%", alignItems: "center" },
  title: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 19,
    textAlign: "center",
  },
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
  raised: { zIndex: 1 },
  pressed: { opacity: 0.7 },
  muted: { opacity: 0.38 },
  eligibleCard: { borderColor: colors.accent },
  selectedCard: { borderColor: colors.warning },
  eligibleName: { backgroundColor: colors.accent },
  selectedName: { backgroundColor: colors.warning },
  swapHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.deep,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 4,
    minHeight: 42,
  },
  swapTitle: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.label,
    fontSize: 15,
  },
  cancel: {
    borderRadius: 9,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelLabel: { color: colors.accent, fontFamily: fonts.label },
  listRow: {
    backgroundColor: "#123B2B",
    minHeight: 48,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderColor: colors.surface,
  },
  listName: { color: colors.text, fontFamily: fonts.label },
  eligibleLabel: { color: colors.accent, paddingRight: 28 },
  selectedLabel: { color: colors.warning },
  swapIcon: { position: "absolute", right: 4 },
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
  viewTab: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  activeViewTab: { backgroundColor: "#102D20" },
  viewLabel: { color: colors.textMuted, fontFamily: fonts.label, fontSize: 13 },
  activeViewLabel: { color: colors.accent },
  pendingTabs: { marginVertical: 5 },
  tabSlot: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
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
