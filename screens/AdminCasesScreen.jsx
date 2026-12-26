import React, { useCallback, useState } from "react";
import { RefreshControl, Text } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { listAllCases } from "../api";
import { showError } from "../notify";
import {
  Button,
  CASE_REASONS,
  Card,
  CaseStatus,
  EmptyState,
  ErrorState,
  ListSkeleton,
  Page,
  Screen,
  Segmented,
  rupees,
} from "../ui";
import { type, useTheme } from "../theme";

const REASONS = Object.fromEntries(
  CASE_REASONS.map(([value, label]) => [value, label]),
);

// The admin's list of cases, oldest open first. The decision is made on the case itself, under
// the messages it rests on.
const AdminCasesScreen = ({ navigation }) => {
  const t = useTheme();
  const [tab, setTab] = useState("open");
  const [cases, setCases] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setCases({ tab, list: await listAllCases(tab) });
      setFailed(false);
    } catch (error) {
      showError(error.message);
      setFailed(true);
    }
  }, [tab]);

  // Reloads on return, so a case just decided moves to the other tab.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const list = cases?.tab === tab ? cases.list : null;
  const muted = [type.caption, { color: t.muted }];

  return (
    <Screen
      title="Problems with deals"
      action={
        <Button
          small
          variant="secondary"
          label="Back"
          onPress={() => navigation.goBack()}
        />
      }
    >
      <Page
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <Segmented
          options={[
            { value: "open", label: "Open" },
            { value: "closed", label: "Decided" },
          ]}
          value={tab}
          onChange={setTab}
        />
        {failed ? (
          <ErrorState
            title="Could not load the cases"
            text="Check your connection and try again."
            onRetry={load}
          />
        ) : list === null ? (
          <ListSkeleton />
        ) : list.length === 0 ? (
          <EmptyState
            icon="checkmark-done-outline"
            title={tab === "open" ? "No open cases" : "No decisions yet"}
            text="Problems buyers and swappers report are listed here."
          />
        ) : (
          list.map((kase) => (
            <Card key={kase.id}>
              <Text style={[type.heading, { color: t.text }]}>
                {kase.ticket}: {kase.coupon.name}, {rupees(kase.coupon.value)}
              </Text>
              <Text style={muted}>{REASONS[kase.reason] ?? kase.reason}</Text>
              <Text style={muted}>
                Cases already upheld against the other side: {kase.strikes}
              </Text>
              <CaseStatus status={kase.status} />
              <Button
                variant="secondary"
                label={
                  kase.status === "open" ? "Read and decide" : "Read the case"
                }
                onPress={() => navigation.navigate("Case", { id: kase.id })}
              />
            </Card>
          ))
        )}
      </Page>
    </Screen>
  );
};

export default AdminCasesScreen;
