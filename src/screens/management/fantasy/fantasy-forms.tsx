import { useRef } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type Control,
  type FieldValues,
  type UseFormReturn,
} from "react-hook-form";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { DateTimeField } from "@/components/date-time-field";
import { theme } from "@/constants/theme";
import { formatMoney, toCents } from "@/features/fantasy/format";
import type {
  FantasyPlayerPricingItem,
  FantasyRoundInput,
  FantasyRulesInput,
  FantasySetup,
  FantasySetupRound,
} from "@/features/fantasy/types";
import { cricketRoles, type Registration } from "@/features/leagues/match-setup";
import { AuthField } from "@/screens/auth/auth-field";
import { Card, dashboardStyles as shared } from "@/screens/shared/ui";
import { ChecklistRow } from "@/screens/management/match-centre-ui";
import { integerBetween } from "@/lib/form-validation";

const moneyPattern = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/;
const scoringPattern = /^-?(?:0|[1-9]\d{0,7})(?:\.\d{1,4})?$/;
const multiplierPattern = /^[1-9]\d{0,3}(?:\.\d{1,2})?$/;
const readText = (value: unknown) => typeof value === "string" ? value.trim() : "";
const readMoney = (value: unknown) =>
  !readText(value) || moneyPattern.test(readText(value)) || "Use up to two decimal places.";
const readScoring = (value: unknown) =>
  !readText(value) || scoringPattern.test(readText(value)) || "Use up to four decimal places.";
const requiredName = (value: unknown) => Boolean(readText(value)) || "Enter a name.";

export function fantasyRoleLabel(role: string) {
  return cricketRoles.find(({ id }) => id === role)?.name ?? role;
}

export function FantasyFormError({ message }: { message?: string }) {
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>{message}</Text>
  ) : null;
}

export function useFantasyFormSubmit<Values extends FieldValues>(
  form: UseFormReturn<Values>,
  save: (values: Values) => Promise<void>,
  onSaved: () => void,
) {
  const submitting = useRef(false);
  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    try {
      await save(values);
      onSaved();
    } catch (error) {
      form.setError("root", {
        message: error instanceof Error ? error.message : "Could not save changes.",
      });
    }
  });

  return async () => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      await submit();
    } finally {
      submitting.current = false;
    }
  };
}

type RulesValues = {
  name: string;
  squadSize: string;
  startingSize: string;
  budget: string;
  maxPerTeam: string;
  transferLimit: string;
  captainMultiplier: string;
  roles: { min: string; max: string }[];
  metrics: { points: string; minimum: string; maximum: string }[];
};

const ruleFields = [
  { name: "squadSize", label: "Squad size", min: 1, max: 50 },
  { name: "startingSize", label: "Starting players", min: 1, max: 50 },
  { name: "maxPerTeam", label: "Maximum players per team (optional)", min: 1, max: 50 },
  { name: "transferLimit", label: "Tournament transfer limit", min: 0, max: 500 },
] as const;

export function FantasyRulesForm({
  setup,
  onSave,
  onSaved,
}: {
  setup: FantasySetup;
  onSave: (input: FantasyRulesInput) => Promise<unknown>;
  onSaved: () => void;
}) {
  const rule = setup.ruleSet;
  const form = useForm<RulesValues>({
    defaultValues: {
      name: rule?.name ?? "",
      squadSize: rule ? String(rule.squadSize) : "",
      startingSize: rule ? String(rule.startingSize) : "",
      budget: rule?.budget ?? "",
      maxPerTeam: rule?.maxPerTeam == null ? "" : String(rule.maxPerTeam),
      transferLimit: rule ? String(rule.transferLimit) : "",
      captainMultiplier: rule?.captainMultiplier ?? "2.00",
      roles: setup.supportedRoles.map((key) => {
        const limit = rule?.roleLimits[key];
        return { min: limit ? String(limit.min) : "", max: limit ? String(limit.max) : "" };
      }),
      metrics: setup.supportedMetrics.map(({ key }) => {
        const weight = rule?.scoringRules.find(({ statKey }) => key === statKey);
        return {
          points: weight?.pointsPerUnit ?? "",
          minimum: weight?.minimum ?? "",
          maximum: weight?.maximum ?? "",
        };
      }),
    },
  });
  const submit = useFantasyFormSubmit(form, async (values) => {
    const squadSize = Number(values.squadSize);
    const startingSize = Number(values.startingSize);
    const maxPerTeam = values.maxPerTeam.trim() ? Number(values.maxPerTeam) : null;
    if (startingSize > squadSize) throw new Error("Starting players cannot exceed squad size.");
    if (maxPerTeam !== null && maxPerTeam > squadSize) {
      throw new Error("Maximum players per team cannot exceed squad size.");
    }

    const roleLimits: FantasyRulesInput["roleLimits"] = {};
    for (const [index, { min, max }] of values.roles.entries()) {
      if (!min.trim() && !max.trim()) continue;
      const key = setup.supportedRoles[index]!;
      const floor = min.trim() ? Number(min) : 0;
      const ceiling = max.trim() ? Number(max) : squadSize;
      if (floor > ceiling || ceiling > squadSize) {
        throw new Error(`Review the limits for ${fantasyRoleLabel(key)}. Maximum must be at least the minimum and within squad size.`);
      }
      roleLimits[key] = { min: floor, max: ceiling };
    }

    const scoringRules = values.metrics.flatMap(({ points, minimum, maximum }, index) => {
      if (!points.trim()) return [];
      if (minimum.trim() && maximum.trim() && Number(minimum) > Number(maximum)) {
        throw new Error(`The maximum for ${setup.supportedMetrics[index]!.name} must be at least its minimum.`);
      }
      return [{
        statKey: setup.supportedMetrics[index]!.key,
        pointsPerUnit: points.trim(),
        minimum: minimum.trim() || null,
        maximum: maximum.trim() || null,
      }];
    });
    if (!scoringRules.length) throw new Error("Enter points for at least one cricket metric.");

    await onSave({
      name: values.name.trim(),
      squadSize,
      startingSize,
      budget: values.budget.trim() || null,
      maxPerTeam,
      transferLimit: Number(values.transferLimit),
      captainMultiplier: values.captainMultiplier.trim(),
      roleLimits,
      scoringRules,
    });
  }, onSaved);
  const busy = form.formState.isSubmitting;
  const control = form.control;

  return (
    <View style={styles.stack}>
      <AuthField control={control} name="name" label="Ruleset name" maxLength={100}
        editable={!busy} rules={{ validate: requiredName }} />
      {ruleFields.map(({ name, label, min, max }) => (
        <AuthField key={name} control={control} name={name} label={label}
          keyboardType="number-pad" editable={!busy}
          rules={{
            validate: (value) =>
              (name === "maxPerTeam" && !readText(value)) || integerBetween(min, max)(readText(value)),
          }}
        />
      ))}
      <AuthField control={control} name="budget" label="Budget (optional)" keyboardType="decimal-pad"
        editable={!busy} rules={{ validate: readMoney }} />
      <AuthField control={control} name="captainMultiplier" label="Captain multiplier"
        keyboardType="decimal-pad" editable={!busy}
        rules={{ validate: (value) => multiplierPattern.test(readText(value)) || "Enter a multiplier of at least 1 with up to two decimal places." }}
      />
      <Text accessibilityRole="header" style={shared.cardTitle}>Role limits</Text>
      <Text style={shared.body}>Blank limits allow any number of players in that role.</Text>
      {setup.supportedRoles.map((role, index) => (
        <Card key={role} style={styles.stack}>
          <Text style={shared.cardTitle}>{fantasyRoleLabel(role)}</Text>
          <View style={styles.columns}>
            <View style={styles.column}>
              <AuthField control={control} name={`roles.${index}.min`} label={`Minimum ${role}`}
                keyboardType="number-pad" editable={!busy}
                rules={{ validate: (value) => !readText(value) || integerBetween(0, 50)(readText(value)) }} />
            </View>
            <View style={styles.column}>
              <AuthField control={control} name={`roles.${index}.max`} label={`Maximum ${role}`}
                keyboardType="number-pad" editable={!busy}
                rules={{ validate: (value) => !readText(value) || integerBetween(0, 50)(readText(value)) }} />
            </View>
          </View>
        </Card>
      ))}
      <Text accessibilityRole="header" style={shared.cardTitle}>Scoring weights</Text>
      <Text style={shared.body}>Leave the weight blank to exclude a metric. Negative weights subtract points.</Text>
      {setup.supportedMetrics.map(({ key, name }, index) => (
        <MetricFields key={key} control={control} index={index} name={name} busy={busy} />
      ))}
      <FantasyFormError message={form.formState.errors.root?.message} />
      <ActionButton loading={busy} onPress={submit}>Save rules</ActionButton>
    </View>
  );
}

function MetricFields({
  control, name, index, busy,
}: {
  control: Control<RulesValues>;
  name: string;
  index: number;
  busy: boolean;
}) {
  const points = useWatch({ control, name: `metrics.${index}.points` });
  return (
    <Card style={styles.stack}>
      <AuthField control={control} name={`metrics.${index}.points`}
        label={`${name} · points per unit`} editable={!busy} rules={{ validate: readScoring }} />
      {points?.trim() ? (
        <View style={styles.columns}>
          <View style={styles.column}>
            <AuthField control={control} name={`metrics.${index}.minimum`} label={`Minimum ${name}`}
              editable={!busy} rules={{ validate: readScoring }} />
          </View>
          <View style={styles.column}>
            <AuthField control={control} name={`metrics.${index}.maximum`} label={`Maximum ${name}`}
              editable={!busy} rules={{ validate: readScoring }} />
          </View>
        </View>
      ) : null}
    </Card>
  );
}

type RoundValues = Omit<FantasyRoundInput, "number"> & { number: string };

export function FantasyRoundForm({
  round, suggestedNumber, timezone, onSave, onSaved,
}: {
  round?: FantasySetupRound;
  suggestedNumber: number;
  timezone: string;
  onSave: (input: FantasyRoundInput) => Promise<unknown>;
  onSaved: () => void;
}) {
  const form = useForm<RoundValues>({
    defaultValues: {
      number: String(round?.number ?? suggestedNumber),
      name: round?.name ?? "",
      deadline: round?.deadline ?? "",
    },
  });
  const submit = useFantasyFormSubmit(form, async (values) => {
    await onSave({ number: Number(values.number), name: values.name.trim(), deadline: values.deadline });
  }, onSaved);
  const busy = form.formState.isSubmitting;
  return (
    <View style={styles.stack}>
      {round ? null : (
        <AuthField control={form.control} name="number" label="Round number" keyboardType="number-pad"
          editable={!busy} rules={{ validate: (value) => integerBetween(1, 500)(value.trim()) }} />
      )}
      <AuthField control={form.control} name="name" label="Round name" maxLength={100}
        editable={!busy} rules={{ validate: requiredName }} />
      <Controller
        control={form.control}
        name="deadline"
        rules={{ required: "Choose a deadline." }}
        render={({ field, fieldState }) => (
          <DateTimeField label="Lock deadline" value={field.value} onChange={field.onChange}
            displayTimezone={timezone} disabled={busy} error={fieldState.error?.message} />
        )}
      />
      <FantasyFormError message={form.formState.errors.root?.message} />
      <ActionButton loading={busy} onPress={submit}>{round ? "Save round" : "Create round"}</ActionButton>
    </View>
  );
}

type PricingValues = { players: { price: string; active: boolean }[] };

export function FantasyPricingForm({
  players, frozen, onSave, onSaved,
}: {
  players: Registration[];
  frozen: boolean;
  onSave: (input: FantasyPlayerPricingItem[]) => Promise<unknown>;
  onSaved: () => void;
}) {
  const form = useForm<PricingValues>({
    defaultValues: { players: players.map((player) => ({ price: player.price ?? "", active: player.isActive })) },
  });
  const submit = useFantasyFormSubmit(form, async (values) => {
    const updates = values.players.flatMap(({ price, active }, index) => {
      const player = players[index]!;
      const update: FantasyPlayerPricingItem = { registrationId: player.id };
      if (!frozen && player.price !== undefined && toCents(price) !== toCents(player.price)) {
        update.price = price.trim() || null;
      }
      if (active !== player.isActive) update.isActive = active;
      return update.price !== undefined || update.isActive !== undefined ? [update] : [];
    });
    if (updates.length) await onSave(updates);
  }, onSaved);
  const busy = form.formState.isSubmitting;
  return (
    <View style={styles.stack}>
      <Text style={shared.body}>
        {frozen ? "Prices are frozen. You can still change player eligibility." : "Leave price blank to clear it."}
      </Text>
      {players.map((player, index) => (
        <Card key={player.id} style={styles.stack}>
          <Controller control={form.control} name={`players.${index}.active`}
            render={({ field }) => (
              <ChecklistRow title={player.name} done={field.value}
                subtitle={`${fantasyRoleLabel(player.role)} · ${field.value ? "Eligible" : "Ineligible"}`}
                onPress={() => { if (!busy) field.onChange(!field.value); }} />
            )}
          />
          {frozen || player.price === undefined ? (
            <Text style={shared.body}>Price {formatMoney(player.price)}</Text>
          ) : (
            <AuthField control={form.control} name={`players.${index}.price`} label={`Price for ${player.name}`}
              keyboardType="decimal-pad" editable={!busy} rules={{ validate: readMoney }} />
          )}
        </Card>
      ))}
      <FantasyFormError message={form.formState.errors.root?.message} />
      <ActionButton loading={busy} disabled={!form.formState.isDirty} onPress={submit}>Save player changes</ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  columns: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  column: { flex: 1, minWidth: 132 },
  error: { color: theme.colors.warning, fontFamily: theme.fonts.label, fontSize: 14 },
});
