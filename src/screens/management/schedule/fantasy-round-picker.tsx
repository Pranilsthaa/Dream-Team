import { Controller, useForm } from "react-hook-form";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { BottomSheet } from "@/components/bottom-sheet";
import { useAssignFantasyFixtureRound } from "@/features/fantasy/hooks";
import type { FantasySetupRound } from "@/features/fantasy/types";
import type { Tournament } from "@/features/leagues/api";
import type { Fixture } from "@/features/leagues/schedule";
import { dashboardStyles as shared } from "@/screens/shared/ui";
import { FantasyFormError, useFantasyFormSubmit } from "@/screens/management/fantasy/fantasy-forms";
import { ChecklistRow, formatFixtureDateTime } from "@/screens/management/match-centre-ui";

export function isRoundEligible(round: FantasySetupRound, fixture: Fixture) {
  return !round.isLocked && Date.parse(round.deadline) <= Date.parse(fixture.date);
}

export function FantasyRoundPicker({
  tournament, fixture, rounds, onClose, onSaved,
}: {
  tournament: Tournament;
  fixture?: Fixture;
  rounds: FantasySetupRound[];
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <BottomSheet open={Boolean(fixture)} onClose={onClose} title="Fantasy round"
      description={fixture ? `Match ${fixture.matchNumber} · ${fixture.team1.name} v ${fixture.team2.name}` : undefined}>
      {fixture ? (
        <AssignmentForm key={`${fixture.id}:${fixture.roundId}`} tournament={tournament}
          fixture={fixture} rounds={rounds} onSaved={onSaved} />
      ) : null}
    </BottomSheet>
  );
}

function AssignmentForm({
  tournament, fixture, rounds, onSaved,
}: {
  tournament: Tournament;
  fixture: Fixture;
  rounds: FantasySetupRound[];
  onSaved: () => void;
}) {
  const original = fixture.roundId ?? null;
  const form = useForm<{ roundId: string | null }>({ defaultValues: { roundId: original } });
  const assignment = useAssignFantasyFixtureRound(tournament.leagueId, tournament.id);
  const eligible = rounds.filter((round) => isRoundEligible(round, fixture));
  const submit = useFantasyFormSubmit(form, async ({ roundId }) => {
    if (roundId === original) return;
    await assignment.mutateAsync({ fixtureId: fixture.id, roundId });
  }, onSaved);
  const busy = form.formState.isSubmitting;
  return (
    <View style={styles.list}>
      {!eligible.length ? (
        <Text style={shared.body}>No unlocked rounds have a deadline at or before this match.</Text>
      ) : null}
      <Controller control={form.control} name="roundId"
        rules={{ validate: (value) => value === null || eligible.some(({ id }) => id === value) || "Select an eligible round." }}
        render={({ field, fieldState }) => (
          <View style={styles.list}>
            <ChecklistRow title="No fantasy round" done={field.value === null}
              onPress={() => { if (!busy) field.onChange(null); }} />
            {eligible.map((round) => (
              <ChecklistRow key={round.id} title={`${round.number}. ${round.name}`}
                subtitle={formatFixtureDateTime(round.deadline, tournament.timezone)}
                done={field.value === round.id}
                onPress={() => { if (!busy) field.onChange(round.id); }} />
            ))}
            <FantasyFormError message={fieldState.error?.message} />
          </View>
        )}
      />
      <FantasyFormError message={form.formState.errors.root?.message} />
      <ActionButton loading={busy} disabled={!form.formState.isDirty} onPress={submit}>Save assignment</ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: 10 } });
