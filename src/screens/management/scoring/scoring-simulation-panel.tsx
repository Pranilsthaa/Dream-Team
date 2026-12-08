import { useState } from "react";
import { useForm } from "react-hook-form";
import { Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { oversLabel, type StaffScorecard } from "@/features/leagues/scoring";
import { simulateOvers, type Simulation } from "@/features/leagues/scoring-simulation";
import { AuthField } from "@/screens/auth/auth-field";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import { integerBetween } from "@/lib/form-validation";

export function ScoringSimulationPanel({ card, teamName, busy, syncing, sync }: {
  card: StaffScorecard;
  teamName: (id: string) => string;
  busy: boolean;
  syncing: boolean;
  sync: (plan: Simulation) => Promise<void>;
}) {
  const [plan, setPlan] = useState<Simulation | null>(null);
  const { control, handleSubmit } = useForm({ defaultValues: { overs: "1" } });
  const preview = handleSubmit(({ overs }) => setPlan(simulateOvers(card, Number(overs))));
  const stale = plan !== null && plan.version !== card.version;
  const grouped = plan?.deliveries.reduce<{ key: string; balls: string[] }[]>((rows, delivery) => {
    const key = `Innings ${delivery.innings} · Over ${Number(delivery.ball.split(".")[0]) + 1}`;
    const ball = delivery.wicket ? "W" : String(delivery.runs);
    const last = rows.at(-1);
    if (last?.key === key) last.balls.push(ball);
    else rows.push({ key, balls: [ball] });
    return rows;
  }, []);
  return (
    <View style={{ gap: 12 }}>
      <AuthField
        control={control}
        name="overs"
        label="Additional overs to simulate"
        keyboardType="number-pad"
        editable={!busy}
        rules={{ validate: (value) => integerBetween(1, card.overs * 2)(String(value)) }}
        onEdit={() => setPlan(null)}
      />
      <Text style={shared.body}>The preview uses legal deliveries with runs and occasional wickets. It stops when the match ends.</Text>
      <ActionButton variant="secondary" disabled={busy} onPress={() => void preview()}>Generate preview</ActionButton>
      {plan ? (
        <>
          <Card style={{ gap: 8 }}>
            <Text style={shared.cardTitle}>Projected score</Text>
            {plan.innings.map((innings) => (
              <Text key={innings.number} style={shared.body}>
                {teamName(innings.battingTeamId)} · {innings.runs}/{innings.wickets} ({oversLabel(innings.legalBalls)} overs)
              </Text>
            ))}
            <Text style={shared.body}>{plan.deliveries.length} simulated deliveries</Text>
          </Card>
          {grouped?.map((row) => <Text key={row.key} style={shared.body}>{row.key} · {row.balls.join("  ")}</Text>)}
          {stale ? <Text style={{ color: theme.colors.warning }}>The scorecard changed. Generate a fresh preview.</Text> : null}
          <Text style={shared.body}>Sync saves these actions to the live scorecard.</Text>
          <ActionButton
            loading={syncing}
            disabled={busy || stale || !plan.deliveries.length}
            onPress={() => void sync(plan)}
          >Sync to server</ActionButton>
        </>
      ) : null}
    </View>
  );
}
