import { useIsFocused, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, Text } from "react-native";

import { theme } from "@/constants/theme";
import {
  dismissals,
  extras,
  matchResultLabel,
  oversLabel,
  usePublicScorecard,
} from "@/features/leagues/scoring";
import { QueryState } from "@/screens/shared/query-state";
import {
  Card,
  LeagueChips,
  SectionHeading,
  dashboardStyles as shared,
} from "@/screens/shared/ui";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function MatchScorecardScreen() {
  const { tournamentId, fixtureId } = useLocalSearchParams();
  if (
    typeof tournamentId !== "string" ||
    !uuid.test(tournamentId) ||
    typeof fixtureId !== "string" ||
    !uuid.test(fixtureId)
  ) {
    return <QueryState empty="This match link is invalid." />;
  }

  return (
    <Scorecard
      key={`${tournamentId}/${fixtureId}`}
      tournamentId={tournamentId}
      fixtureId={fixtureId}
    />
  );
}

function Scorecard({
  tournamentId,
  fixtureId,
}: {
  tournamentId: string;
  fixtureId: string;
}) {
  const focused = useIsFocused();
  const query = usePublicScorecard(tournamentId, fixtureId, focused);
  const [selected, select] = useState<string>();
  const [refreshing, setRefreshing] = useState(false);
  const card = query.data;
  const innings =
    card?.innings.find((item) => String(item.number) === selected) ??
    card?.innings.at(-1);
  const teamName = (id: string) =>
    id === card?.team1.id ? card.team1.name : card?.team2.name;
  const playerName = (id: string) =>
    card?.players.find((player) => player.id === id)?.name ?? "Player";
  const official = card?.official;
  const resultLabel = official && card ? matchResultLabel(official, card) : undefined;

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={shared.scroll}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={theme.colors.accent}
          onRefresh={() => {
            setRefreshing(true);
            void query.refetch().finally(() => setRefreshing(false));
          }}
        />
      }
    >
      {query.error ? (
        <QueryState error={query.error} retry={() => void query.refetch()} />
      ) : null}
      {!card && !query.error ? (
        <QueryState
          loading={query.isLoading}
          empty="Waiting for the scorecard."
        />
      ) : null}
      {card ? (
        <Card>
          <Text accessibilityRole="header" style={shared.cardTitle}>
            {card.team1.name} vs {card.team2.name}
          </Text>
          {official ? (
            <Text style={shared.body}>
              {resultLabel ? `Official result · ${resultLabel}` : "Official result"}
            </Text>
          ) : card.status === "live" ? (
            <Text style={shared.body}>Live</Text>
          ) : null}
          {card.innings.map((item) => (
            <Text key={item.number} style={shared.body}>
              {teamName(item.battingTeamId)} · {item.runs}/{item.wickets} (
              {oversLabel(item.legalBalls)} overs)
            </Text>
          ))}
          {!innings && !official ? (
            <Text style={shared.body}>Awaiting first ball.</Text>
          ) : null}
        </Card>
      ) : null}
      {card && innings ? (
        <>
          <LeagueChips
            items={card.innings.map((item) => ({
              id: String(item.number),
              name: `Innings ${item.number}`,
            }))}
            selected={String(innings.number)}
            onSelect={select}
          />
          <SectionHeading>Batting</SectionHeading>
          <Card>
            <Text style={shared.body}>Runs (balls) · 4s · 6s</Text>
            {card.players
              .filter((player) => player.teamId === innings.battingTeamId)
              .map((player) => (
                <Text key={player.id} style={shared.body}>
                  {player.name} ·{" "}
                  {innings.usedBatters.includes(player.id)
                    ? `${player.runs} (${player.balls_faced}) · ${player.fours} · ${player.sixes}`
                    : "Yet to bat"}
                </Text>
              ))}
          </Card>
          <SectionHeading>Bowling</SectionHeading>
          <Card>
            <Text style={shared.body}>Overs · Runs · Wickets</Text>
            {card.players
              .filter((player) => player.teamId === innings.bowlingTeamId)
              .map((player) => (
                <Text key={player.id} style={shared.body}>
                  {player.name} · {oversLabel(player.balls_bowled)} ·{" "}
                  {player.runs_conceded} · {player.wickets}
                </Text>
              ))}
          </Card>
          <SectionHeading>Recent deliveries</SectionHeading>
          <Card>
            {innings.balls.length ? (
              innings.balls
                .slice(-6)
                .reverse()
                .map((ball) => (
                  <Text key={ball.sequence} style={shared.body}>
                    {ball.over}.{ball.ballInOver} · {playerName(ball.bowlerId)}{" "}
                    to {playerName(ball.strikerId)}
                    {ball.runs === 1 ? " · 1 run" : ` · ${ball.runs} runs`}
                    {ball.extra
                      ? ` · ${extras.find((item) => item.id === ball.extra)?.name}`
                      : ""}
                    {ball.dismissal
                      ? ` · ${dismissals.find((item) => item.id === ball.dismissal)?.name}`
                      : ""}
                  </Text>
                ))
            ) : (
              <Text style={shared.body}>Awaiting first ball.</Text>
            )}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}
