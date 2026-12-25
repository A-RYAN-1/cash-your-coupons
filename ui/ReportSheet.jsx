import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { reportCoupon } from "../api";
import { showSuccess } from "../notify";
import { Button, Field } from "./core";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useStyles } from "./useStyles";
import { TARGET, space, type } from "../theme";

// The values are the server's (server/validation.js).
export const REPORT_REASONS = [
  ["fake", "Fake coupon", "This offer does not exist or was made up."],
  ["used", "Code already used", "The code was redeemed or does not work."],
  [
    "wrong",
    "Wrong details",
    "The value, brand, category or expiry date is not true.",
  ],
  ["offensive", "Offensive", "Abusive words or content in the listing."],
  ["other", "Something else", "Tell us in the note."],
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

// Report one listing: a reason with a line that explains it, and an optional note. `coupon` is
// null when closed.
export function ReportSheet({ coupon, onClose, onDone }) {
  const s = useStyles(styles);
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await reportCoupon(coupon.id, { reason, note });
      showSuccess("Report sent. The coupon is hidden until it is reviewed.");
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={coupon !== null}
      title="Report this coupon"
      onClose={onClose}
      footer={
        <Button
          label="Send report"
          style={s.send}
          loading={busy}
          disabled={!reason}
          onPress={send}
        />
      }
    >
      <View style={s.body}>
        <Text style={s.about}>
          The coupon is hidden while an admin checks it. The seller is not told
          who reported it.
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Reason for the report"
        >
          {REPORT_REASONS.map(([value, label, hint]) => (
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
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          maxLength={200}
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
