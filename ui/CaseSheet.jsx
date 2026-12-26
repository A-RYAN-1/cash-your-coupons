import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { openCase } from "../api";
import { showSuccess } from "../notify";
import { Button, Field } from "./core";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useStyles } from "./useStyles";
import { TARGET, space, type } from "../theme";

// The values are the server's (server/validation.js).
export const CASE_REASONS = [
  ["invalid_code", "Code does not work", "The shop or app refused it."],
  ["used", "Already used", "The code was redeemed before you got it."],
  ["expired", "Expired", "It ran out before the date on the listing."],
  ["not_as_described", "Not as described", "Value, brand or terms differ."],
  ["other", "Something else", "Tell us below."],
];

const styles = (t) => ({
  body: { gap: space.md },
  about: { ...type.body, color: t.muted },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: TARGET,
    paddingVertical: space.xs,
  },
  words: { flex: 1 },
  label: { ...type.label, color: t.text },
  hint: { ...type.caption, color: t.muted },
  error: { ...type.caption, color: t.danger },
  send: { flex: 1 },
});

// Open a case on one finished deal. `target` is { deal, name }, or null when closed; `deal` is
// { purchaseId } or { exchangeId }.
export function CaseSheet({ target, onClose, onDone }) {
  const s = useStyles(styles);
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const made = await openCase({ ...target.deal, reason, note });
      showSuccess(`Case ${made.ticket} opened. You can follow it from Orders.`);
      onDone(made);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={target !== null}
      title="Report a problem"
      onClose={onClose}
      footer={
        <Button
          label="Send"
          style={s.send}
          loading={busy}
          disabled={!reason || !note.trim()}
          onPress={send}
        />
      }
    >
      <View style={s.body}>
        <Text style={s.about}>
          {target?.name}. The other person and an admin can read what you write.
          Neither of you is named.
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="What is wrong">
          {CASE_REASONS.map(([value, label, hint]) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`${label}. ${hint}`}
              aria-checked={value === reason}
              onPress={() => setReason(value)}
              style={s.reason}
            >
              <Icon
                name={value === reason ? "radio-button-on" : "radio-button-off"}
                tone={value === reason ? "accent" : "muted"}
              />
              <View style={s.words}>
                <Text style={s.label}>{label}</Text>
                <Text style={s.hint}>{hint}</Text>
              </View>
            </Pressable>
          ))}
        </View>
        <Field
          label="What happened"
          value={note}
          onChangeText={setNote}
          maxLength={500}
          placeholder="What did you see?"
        />
        {error ? (
          <Text style={s.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}
