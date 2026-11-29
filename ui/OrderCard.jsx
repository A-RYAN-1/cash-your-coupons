import React from "react";
import { Text, View } from "react-native";
import { Card, CodeBox, Pill, rupees } from "./core";
import { Tile } from "./Tile";
import { useStyles } from "./useStyles";
import { space, type } from "../theme";

const styles = (t) => ({
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  heading: { flex: 1, gap: space.xxs },
  name: { ...type.heading, color: t.text },
  line: { ...type.caption, color: t.muted },
  value: { ...type.title, color: t.text, fontVariant: ["tabular-nums"] },
  foot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
});

const day = (date) =>
  new Date(date).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

// One finished or running deal as a history row: brand tile, what and when, value, a status
// pill and, for a bought coupon, the voucher code to reveal (pattern B29).
export function OrderCard({
  name,
  category,
  value,
  verb,
  date,
  status,
  tone,
  code,
  note,
  action,
}) {
  const s = useStyles(styles);
  return (
    <Card>
      <View style={s.top}>
        <Tile name={name} category={category} />
        <View style={s.heading}>
          <Text style={s.name}>{name}</Text>
          <Text style={s.line}>
            {verb} {day(date)}
          </Text>
        </View>
        <Text style={s.value}>{rupees(value)}</Text>
      </View>
      <View style={s.foot}>
        <Pill label={status} tone={tone} />
        {action}
      </View>
      {code ? <CodeBox label={code.label} code={code.value} /> : null}
      {note ? <Text style={s.line}>{note}</Text> : null}
    </Card>
  );
}
