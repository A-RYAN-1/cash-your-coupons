import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { rateDeal } from "../api";
import { showSuccess } from "../notify";
import { Button, Field } from "./core";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useStyles } from "./useStyles";
import { TARGET, space, type } from "../theme";

const WORDS = ["", "Bad", "Poor", "Okay", "Good", "Great"];

const styles = (t) => ({
  body: { gap: space.md },
  about: { ...type.body, color: t.muted },
  stars: { flexDirection: "row", gap: space.xs },
  star: {
    width: TARGET,
    height: TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
  word: { ...type.heading, color: t.text },
  error: { ...type.caption, color: t.danger },
  send: { flex: 1 },
});

// Rate the other side of one finished deal: stars and an optional note. `target` is null when
// closed; give the sheet a key per deal so it starts empty.
export function RatingSheet({ target, onClose, onDone }) {
  const s = useStyles(styles);
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await rateDeal({ ...target.deal, stars, note });
      showSuccess("Thank you. Your rating is saved.");
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={target !== null}
      title={target ? `Rate the ${target.who}` : ""}
      onClose={onClose}
      footer={
        <Button
          label="Send rating"
          style={s.send}
          loading={busy}
          disabled={stars === 0}
          onPress={send}
        />
      }
    >
      <View style={s.body}>
        <Text style={s.about}>
          {`How was the deal for ${target?.name}? Others see your stars and note, not your name. A rating cannot be changed.`}
        </Text>
        <View
          style={s.stars}
          accessibilityRole="radiogroup"
          accessibilityLabel="Stars"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={`${n} of 5, ${WORDS[n]}`}
              aria-checked={n === stars}
              onPress={() => setStars(n)}
              style={s.star}
            >
              <Icon
                name={n <= stars ? "star" : "star-outline"}
                size="xl"
                tone={n <= stars ? "warning" : "muted"}
              />
            </Pressable>
          ))}
        </View>
        <Text style={s.word}>{WORDS[stars] || "Tap a star"}</Text>
        <Field
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          maxLength={200}
          placeholder="For example: the code worked at once"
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
