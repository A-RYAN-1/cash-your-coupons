import React, { useState, useEffect, useCallback } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import { getProfile, saveProfile, logout } from "../api";
import { showError, showSuccess } from "../notify";
import {
  Button,
  Card,
  Dialog,
  ErrorState,
  Field,
  Page,
  Skeleton,
  Screen,
} from "../ui";
import { radius, space, type, useTheme } from "../theme";

const DETAILS = [
  ["name", "Name"],
  ["gender", "Gender"],
  ["age", "Age"],
  ["phone", "Phone"],
  ["address", "Address"],
  ["dob", "Date of birth"],
];

const pickDetails = (profile) =>
  Object.fromEntries(DETAILS.map(([key]) => [key, profile[key] ?? ""]));

// Account: the signed-in email, the personal details and sign out. Deals live on Orders.
const ProfileScreen = () => {
  const t = useTheme();
  const [email, setEmail] = useState("");
  const [details, setDetails] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const profile = await getProfile();
      setFailed(false);
      setEmail(profile.email);
      setDetails(pickDetails(profile));
    } catch (error) {
      showError(error.message);
      setFailed(true);
      setDetails((current) => current ?? pickDetails({}));
    }
  }, []);

  useEffect(() => {
    // Load on mount; the loader sets state only after the request returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const save = async () => {
    setSaving(true);
    try {
      setDetails(pickDetails(await saveProfile(editing)));
      setEditing(null);
      showSuccess("Profile saved.");
    } catch (error) {
      showError(error.message);
    } finally {
      setSaving(false);
    }
  };

  if (details === null) {
    return (
      <Screen title="Account">
        <View style={{ padding: space.md, gap: space.md }}>
          <Card>
            {DETAILS.slice(0, 4).map(([key]) => (
              <View
                key={key}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  paddingVertical: space.sm,
                }}
              >
                <Skeleton width={70} height={12} />
                <Skeleton width={110} height={14} />
              </View>
            ))}
          </Card>
          <Skeleton height={44} round={radius.md} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen title="Account" subtitle={email}>
      <Page
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        {failed ? (
          <ErrorState
            title="Could not load your profile"
            text="Check your connection and try again."
            onRetry={load}
          />
        ) : null}
        <Card>
          <View style={styles.cardHead}>
            <Text style={[type.heading, { color: t.text }]}>Your details</Text>
            <Button
              small
              variant="secondary"
              label="Edit"
              onPress={() => setEditing(details)}
            />
          </View>
          {DETAILS.map(([key, label]) => (
            <View key={key} style={[styles.row, { borderTopColor: t.border }]}>
              <Text style={[type.caption, { color: t.muted }]}>{label}</Text>
              <Text
                style={[
                  type.body,
                  styles.rowValue,
                  { color: details[key] ? t.text : t.muted },
                ]}
              >
                {details[key] || "Not set"}
              </Text>
            </View>
          ))}
        </Card>

        <Button label="Sign out" variant="secondary" onPress={logout} />
      </Page>

      <Dialog
        visible={editing !== null}
        title="Edit details"
        onClose={() => setEditing(null)}
        actions={
          <>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setEditing(null)}
              disabled={saving}
            />
            <Button label="Save" onPress={save} loading={saving} />
          </>
        }
      >
        <View style={styles.form}>
          {editing &&
            DETAILS.map(([key, label]) => (
              <Field
                key={key}
                label={label}
                value={editing[key]}
                onChangeText={(text) =>
                  setEditing((current) => ({ ...current, [key]: text }))
                }
                keyboardType={
                  key === "age"
                    ? "number-pad"
                    : key === "phone"
                      ? "phone-pad"
                      : "default"
                }
                placeholder={key === "dob" ? "DD-MM-YYYY" : undefined}
                maxLength={key === "dob" ? 10 : undefined}
              />
            ))}
        </View>
      </Dialog>
    </Screen>
  );
};

const styles = StyleSheet.create({
  cardHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowValue: { flexShrink: 1, textAlign: "right" },
  form: { gap: space.sm + 4 },
});

export default ProfileScreen;
