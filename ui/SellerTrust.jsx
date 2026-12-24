import React from "react";
import { Text, View } from "react-native";
import { Icon } from "./Icon";
import { useStyles } from "./useStyles";
import { space, type } from "../theme";

const styles = (t) => ({
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  text: { ...type.label, color: t.muted },
  score: { color: t.text },
});

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// A seller's record in one line: average, how many ratings it rests on, and finished deals.
export function SellerTrust({ seller }) {
  const s = useStyles(styles);
  if (!seller) return null;
  if (seller.ratings === 0) {
    return (
      <Text style={s.text}>
        {seller.deals === 0
          ? "New seller"
          : `${count(seller.deals, "deal")}, not rated yet`}
      </Text>
    );
  }
  return (
    <View style={s.row}>
      <Icon name="star" size="sm" tone="warning" />
      <Text style={s.text}>
        <Text style={s.score}>{seller.rating.toFixed(1)}</Text>
        {` from ${count(seller.ratings, "rating")}, ${count(seller.deals, "deal")}`}
      </Text>
    </View>
  );
}
