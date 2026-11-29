import React from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "./Icon";
import { useStyles } from "./useStyles";
import { TARGET, radius, space, type } from "../theme";

const styles = (t) => ({
  group: {
    backgroundColor: t.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: t.border,
    overflow: "hidden",
  },
  heading: { ...type.label, color: t.muted, marginBottom: space.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: TARGET,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  divider: { borderTopWidth: 1, borderTopColor: t.border },
  badge: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: t.surfaceAlt,
  },
  badgeDanger: { backgroundColor: t.dangerSoft },
  grow: { flex: 1 },
  label: { ...type.body, color: t.text },
  labelDanger: { color: t.danger },
  value: { ...type.caption, color: t.muted, flexShrink: 1, textAlign: "right" },
});

// A titled group of rows in one rounded card: icon, label, optional value and a chevron when the
// row is tappable (pattern B30). `rows` are { icon, label, value, onPress, danger }.
export function ListGroup({ title, rows }) {
  const s = useStyles(styles);
  return (
    <View>
      {title ? <Text style={s.heading}>{title}</Text> : null}
      <View style={s.group}>
        {rows.map((row, i) => {
          const body = (
            <>
              {row.icon ? (
                <View style={[s.badge, row.danger && s.badgeDanger]}>
                  <Icon name={row.icon} tone={row.danger ? "danger" : "text"} />
                </View>
              ) : null}
              <Text
                style={[s.label, s.grow, row.danger && s.labelDanger]}
                numberOfLines={1}
              >
                {row.label}
              </Text>
              {row.value !== undefined ? (
                <Text style={s.value} numberOfLines={1}>
                  {row.value}
                </Text>
              ) : null}
              {row.onPress && !row.danger ? (
                <Icon name="chevron-forward" size="sm" tone="muted" />
              ) : null}
            </>
          );
          const style = [s.row, i > 0 && s.divider];
          return row.onPress ? (
            <Pressable
              key={row.label}
              accessibilityRole="button"
              accessibilityLabel={
                row.value ? `${row.label}, ${row.value}` : row.label
              }
              onPress={row.onPress}
              style={style}
            >
              {body}
            </Pressable>
          ) : (
            <View key={row.label} style={style}>
              {body}
            </View>
          );
        })}
      </View>
    </View>
  );
}
