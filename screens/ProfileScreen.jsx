import React, { useState, useEffect, useCallback } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import {
  deleteAccount,
  exportData,
  getProfile,
  logout,
  saveProfile,
} from "../api";
import { showError, showSuccess } from "../notify";
import { LEGAL_PAGES, openPage } from "../ui/legal";
import { saveJson } from "../ui/saveFile";
import {
  Button,
  Card,
  ErrorState,
  Field,
  ListGroup,
  Page,
  Sheet,
  Skeleton,
  Screen,
} from "../ui";
import { centred, radius, space, type, useLayout, useTheme } from "../theme";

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
const initialsOf = (name, email) =>
  (name.trim() || email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

const ProfileScreen = ({ navigation }) => {
  const t = useTheme();
  const { read } = useLayout();
  const [email, setEmail] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [details, setDetails] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  // null while the delete sheet is closed, else the password typed so far
  const [password, setPassword] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const profile = await getProfile();
      setFailed(false);
      setEmail(profile.email);
      setIsAdmin(profile.role === "admin");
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

  const download = async () => {
    try {
      await saveJson("cash-your-coupons-data.json", await exportData());
    } catch (error) {
      showError(error.message);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteAccount(password);
      showSuccess("Account deleted.");
    } catch (error) {
      showError(error.message);
      setDeleting(false);
    }
  };

  if (details === null) {
    return (
      <Screen title="Account">
        <View style={{ ...centred(read), padding: space.md, gap: space.md }}>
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
    <Screen title="Account">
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
        <View style={styles.hero}>
          <View style={[styles.avatar, { backgroundColor: t.accentSoft }]}>
            <Text style={[type.title, { color: t.accent }]}>
              {initialsOf(details.name, email)}
            </Text>
          </View>
          <View style={styles.heroText}>
            <Text style={[type.heading, { color: t.text }]}>
              {details.name || "Add your name"}
            </Text>
            <Text style={[type.caption, { color: t.muted }]}>{email}</Text>
          </View>
        </View>

        <ListGroup
          title="YOUR DETAILS"
          rows={DETAILS.map(([key, label]) => ({
            label,
            value: details[key] || "Not set",
            onPress: () => setEditing(details),
          }))}
        />

        <ListGroup
          title="SHORTCUTS"
          rows={[
            {
              icon: "receipt-outline",
              label: "Your orders",
              onPress: () => navigation.navigate("Orders"),
            },
            {
              icon: "pricetag-outline",
              label: "Sell a coupon",
              onPress: () => navigation.navigate("Sell"),
            },
            ...(isAdmin
              ? [
                  {
                    icon: "flag-outline",
                    label: "Reported coupons",
                    onPress: () => navigation.navigate("ReviewReports"),
                  },
                  {
                    icon: "chatbubbles-outline",
                    label: "Problems with deals",
                    onPress: () => navigation.navigate("AdminCases"),
                  },
                ]
              : []),
          ]}
        />

        <ListGroup
          title="ABOUT"
          rows={LEGAL_PAGES.map(([name, label, icon]) => ({
            icon,
            label,
            onPress: () => openPage(name),
          }))}
        />

        <ListGroup
          title="YOUR DATA"
          rows={[
            {
              icon: "download-outline",
              label: "Download my data",
              onPress: download,
            },
            {
              icon: "trash-outline",
              label: "Delete account",
              danger: true,
              onPress: () => setPassword(""),
            },
          ]}
        />

        <ListGroup
          rows={[
            {
              icon: "log-out-outline",
              label: "Sign out",
              danger: true,
              onPress: logout,
            },
          ]}
        />
      </Page>

      <Sheet
        visible={editing !== null}
        title="Edit details"
        onClose={() => setEditing(null)}
        footer={
          <View style={styles.footer}>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setEditing(null)}
              disabled={saving}
            />
            <Button label="Save" onPress={save} loading={saving} />
          </View>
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
      </Sheet>

      <Sheet
        visible={password !== null}
        title="Delete account"
        onClose={() => setPassword(null)}
        footer={
          <View style={styles.footer}>
            <Button
              label="Keep my account"
              variant="secondary"
              onPress={() => setPassword(null)}
              disabled={deleting}
            />
            <Button
              label="Delete account"
              variant="danger"
              onPress={remove}
              loading={deleting}
              disabled={!password}
            />
          </View>
        }
      >
        <View style={styles.form}>
          <Text style={[type.body, { color: t.text }]}>
            Your details and unsold coupon codes are erased and you are signed
            out. Open swap offers are cancelled. This cannot be undone.
          </Text>
          <Field
            label="Password"
            value={password ?? ""}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
          />
        </View>
      </Sheet>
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
  footer: { flexDirection: "row", gap: space.sm, justifyContent: "flex-end" },
  hero: { flexDirection: "row", alignItems: "center", gap: space.md },
  heroText: { flex: 1, gap: space.xxs },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default ProfileScreen;
