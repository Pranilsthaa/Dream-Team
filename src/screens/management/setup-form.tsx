import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronUp } from "lucide-react-native";
import { useRef, useState } from "react";
import { Controller, useForm, type UseFormReturn } from "react-hook-form";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { DateTimeField } from "@/components/date-time-field";
import { theme } from "@/constants/theme";
import { apiClient } from "@/lib/api/client";
import { toast } from "@/lib/sonner";
import { AuthField } from "@/screens/auth/auth-field";
import { LeagueChips, dashboardStyles as shared } from "@/screens/shared/ui";

type Values = Record<string, string | string[]>;
type Choice = { id: string; name: string; detail?: string };

export type SetupAction = {
  title: string;
  description?: string;
  method: "post" | "put" | "patch" | "delete";
  path: string;
  submitLabel?: string;
  fields?: Field[];
  body?: (values: Values) => object;
};

export type Field = {
  key: string;
  label: string;
  initial?: string;
  choices?: Choice[];
  multiple?: { min: number; max: number };
  maxLength?: number;
  number?: boolean;
  dateTime?: { displayTimezone: string };
  optional?: boolean;
  validate?: (value: string) => boolean | string;
};

const SAVED_TOASTS: Record<string, string> = {
  "Publish schedule": "Schedule published",
  "Mark match live": "Match is live",
  "Cancel match": "Match cancelled",
  "Delete fixture": "Fixture deleted",
  "Create team": "Team added",
  "Edit team": "Team updated",
  "Enroll team": "Team enrolled",
  "Remove tournament team": "Team removed from tournament",
  "Create player": "Player added",
  "Edit player": "Player updated",
  "New fixture": "Fixture created",
  "Edit fixture": "Fixture updated",
  "Set lineups": "Lineups confirmed",
  "Set tournament team": "Player assigned",
  "Change tournament assignment": "Player assigned",
  "Remove player registration": "Registration removed",
};

export function SetupForm({
  action,
  onSaved,
  validate,
}: {
  action: SetupAction;
  onSaved: () => void;
  validate?: (values: Values) => string | undefined;
}) {
  const queryClient = useQueryClient();
  const submitting = useRef(false);
  const mutation = useMutation({
    mutationFn: async (values: Values) => {
      await apiClient.request({
        method: action.method,
        url: action.path,
        data: action.body?.(values),
      });
    },
    retry: false,
    networkMode: "always",
  });
  const form = useForm<Values>({
    defaultValues: Object.fromEntries(
      (action.fields ?? []).map((field) => [
        field.key,
        field.multiple ? [] : (field.initial ?? ""),
      ]),
    ),
  });
  const submit = form.handleSubmit(async (values) => {
    form.clearErrors("root");
    const invalid = validate?.(values);
    if (invalid) {
      form.setError("root", { message: invalid });
      return;
    }
    try {
      await mutation.mutateAsync(values);
    } catch (error) {
      form.setError("root", {
        message:
          error instanceof Error ? error.message : "Could not save changes.",
      });
      return;
    }
    await queryClient.invalidateQueries({
      predicate: (query) =>
        [
          "match-setup",
          "staff-schedule",
          "lineup-status",
          "tournaments",
        ].includes(String(query.queryKey[0])),
    });
    onSaved();
    toast.success(SAVED_TOASTS[action.title] ?? "Changes saved.");
  });
  const busy = form.formState.isSubmitting;
  const error = form.formState.errors.root?.message;
  return (
    <View style={styles.form}>
      {action.fields?.map((field) => (
        <SetupField key={field.key} field={field} form={form} busy={busy} />
      ))}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <ActionButton
        loading={busy}
        onPress={async () => {
          if (submitting.current) return;
          submitting.current = true;
          try {
            await submit();
          } finally {
            submitting.current = false;
          }
        }}
      >
        {action.submitLabel ?? "Save"}
      </ActionButton>
    </View>
  );
}

function SetupField({
  field,
  form,
  busy,
}: {
  field: Field;
  form: UseFormReturn<Values>;
  busy: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  if (field.dateTime) {
    return (
      <Controller
        control={form.control}
        name={field.key}
        rules={{ required: "Choose a date and time." }}
        render={({ field: input, fieldState }) => (
          <DateTimeField
            label={field.label}
            value={String(input.value)}
            onChange={input.onChange}
            displayTimezone={field.dateTime?.displayTimezone}
            disabled={busy}
            error={fieldState.error?.message}
          />
        )}
      />
    );
  }
  if (!field.choices) {
    return (
      <AuthField
        control={form.control}
        name={field.key}
        label={field.label}
        editable={!busy}
        autoCapitalize="none"
        maxLength={field.maxLength}
        keyboardType={field.number ? "number-pad" : "default"}
        rules={{
          validate: (input) => {
            const value = String(input).trim();
            if (!value) return field.optional || "Required.";
            return field.validate?.(value) ?? true;
          },
        }}
      />
    );
  }
  const choices = field.choices;
  const limits = field.multiple;
  return (
    <Controller
      control={form.control}
      name={field.key}
      rules={{
        validate: (value) => {
          if (field.multiple && Array.isArray(value)) {
            if (value.length < field.multiple.min)
              return `Select at least ${field.multiple.min} players.`;
            return (
              (value.length <= field.multiple.max &&
                value.every((id) => choices.some((item) => item.id === id))) ||
              "Review the selected players."
            );
          }
          return (
            choices.some((item) => item.id === value) || "Select an option."
          );
        },
      }}
      render={({ field: input, fieldState }) => {
        const selected = Array.isArray(input.value)
          ? input.value
          : [input.value];
        return (
          <View>
            {limits ? (
              <View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => setExpanded((current) => !current)}
                  style={styles.choiceHeader}
                >
                  <View style={styles.choiceCopy}>
                    <Text style={shared.cardTitle}>{field.label}</Text>
                    <Text style={shared.body} accessibilityLiveRegion="polite">
                      {selected.length} of {limits.max} selected
                    </Text>
                  </View>
                  {expanded ? (
                    <ChevronUp size={20} color={theme.colors.accent} />
                  ) : (
                    <ChevronDown size={20} color={theme.colors.accent} />
                  )}
                </Pressable>
                {expanded ? (
                  <View style={styles.choices}>
                    {choices.map(({ id, name, detail }) => {
                      const checked = selected.includes(id);
                      const disabled =
                        busy || (!checked && selected.length >= limits.max);
                      return (
                        <Pressable
                          key={id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked, disabled }}
                          disabled={disabled}
                          onPress={() =>
                            input.onChange(
                              checked
                                ? selected.filter((item) => item !== id)
                                : [...selected, id],
                            )
                          }
                          style={[
                            styles.choice,
                            checked && styles.checkedChoice,
                            disabled && styles.disabledChoice,
                          ]}
                        >
                          <View
                            style={[
                              styles.checkbox,
                              checked && styles.checkedBox,
                            ]}
                          >
                            {checked ? (
                              <Check size={15} color={theme.colors.ink} />
                            ) : null}
                          </View>
                          <View style={styles.choiceCopy}>
                            <Text style={styles.choiceName}>{name}</Text>
                            {detail ? (
                              <Text style={shared.body}>{detail}</Text>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : (
              <>
                <Text style={shared.body}>{field.label}</Text>
                <LeagueChips
                  items={choices}
                  selected={selected[0]}
                  onSelect={(id) => {
                    if (!busy) input.onChange(id);
                  }}
                />
              </>
            )}
            {fieldState.error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {fieldState.error.message}
              </Text>
            ) : null}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  choiceHeader: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: theme.colors.surface,
  },
  choices: { gap: 6, marginVertical: 8 },
  choice: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.deep,
  },
  checkedChoice: {
    borderColor: theme.colors.accent,
    backgroundColor: theme.colors.surface,
  },
  disabledChoice: { opacity: 0.6 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: theme.colors.textMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  checkedBox: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  choiceCopy: { flex: 1 },
  choiceName: {
    color: theme.colors.text,
    fontFamily: theme.fonts.label,
    fontSize: 15,
  },
  error: {
    color: theme.colors.warning,
    fontFamily: theme.fonts.label,
    fontSize: 14,
  },
});
