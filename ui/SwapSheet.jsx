import React from "react";
import { Text, View } from "react-native";
import { Card, EmptyState, Pill, rupees } from "./core";
import { Sheet } from "./Sheet";
import { Tile } from "./Tile";
import { useStyles } from "./useStyles";
import { space, type } from "../theme";

const styles = (t) => ({
  target: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingBottom: space.sm,
  },
  grow: { flex: 1, gap: space.xxs },
  name: { ...type.heading, color: t.text },
  caption: { ...type.caption, color: t.muted },
  label: { ...type.label, color: t.muted },
  value: { ...type.title, color: t.text, fontVariant: ["tabular-nums"] },
  list: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
});

// How much the offered coupon is worth against the wanted one, in plain words.
const difference = (give, get) => {
  const gap = Number(give) - Number(get);
  if (gap === 0) return { label: "Same value", tone: "good" };
  return gap > 0
    ? { label: `${rupees(gap)} more than theirs`, tone: "warn" }
    : { label: `${rupees(-gap)} less than theirs` };
};

// Bottom sheet for starting a swap: the coupon you want on top, your own listed coupons below as
// cards that show the value gap; a tap sends the offer (patterns B2, B29).
export function SwapSheet({ target, mine, busy, onPick, onClose }) {
  const s = useStyles(styles);
  return (
    <Sheet visible={target !== null} title="Offer a swap" onClose={onClose}>
      {target ? (
        <View style={s.target}>
          <Tile name={target.name} category={target.category} size="lg" />
          <View style={s.grow}>
            <Text style={s.caption}>You get</Text>
            <Text style={s.name}>{target.name}</Text>
          </View>
          <Text style={s.value}>{rupees(target.value)}</Text>
        </View>
      ) : null}
      <Text style={s.label}>PICK WHAT YOU GIVE</Text>
      {mine === null ? null : mine.length === 0 ? (
        <EmptyState
          title="Nothing to offer"
          text="List a coupon on the Sell tab first, then come back to offer it."
        />
      ) : (
        <View style={s.list}>
          {mine.map((own) => {
            const gap = difference(own.value, target?.value);
            return (
              <Card
                key={own.id}
                label={`Offer ${own.name} ${gap.label} ${rupees(own.value)}`}
                onPress={busy ? undefined : () => onPick(own)}
              >
                <View style={s.row}>
                  <Tile name={own.name} category={own.category} />
                  <View style={s.grow}>
                    <Text style={s.name}>{own.name}</Text>
                    <Pill label={gap.label} tone={gap.tone} />
                  </View>
                  <Text style={s.value}>{rupees(own.value)}</Text>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}
