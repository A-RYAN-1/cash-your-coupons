import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { decideReport, listReports } from "../api";
import { confirmAction, showError, showSuccess } from "../notify";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  ListSkeleton,
  Page,
  Pill,
  REPORT_REASONS,
  Screen,
  Segmented,
  rupees,
} from "../ui";
import { space, type, useTheme } from "../theme";

const REASONS = Object.fromEntries(
  REPORT_REASONS.map(([value, label]) => [value, label]),
);

const removals = (n) =>
  n === 0
    ? "No coupon of this seller has been removed before."
    : `${n} of this seller's coupons ${n === 1 ? "has" : "have"} been removed.`;

// The admin's queue: one card per report with the coupon, the reason and one question.
const ReviewReportsScreen = ({ navigation }) => {
  const t = useTheme();
  const [tab, setTab] = useState("open");
  const [reports, setReports] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deciding, setDeciding] = useState(null);

  const load = useCallback(async () => {
    try {
      setReports({ tab, list: await listReports(tab) });
      setFailed(false);
    } catch (error) {
      showError(error.message);
      setFailed(true);
    }
  }, [tab]);

  useEffect(() => {
    // Load on mount and on a tab change; state is set only after the request returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const decide = async (report, decision) => {
    if (
      decision === "remove" &&
      !(await confirmAction(
        "Take this coupon down?",
        `"${report.coupon.name}" leaves the market for good and offers to swap it are cancelled.`,
        "Remove",
      ))
    )
      return;
    setDeciding(report.id);
    try {
      await decideReport(report.id, decision);
      showSuccess(
        decision === "remove"
          ? "Coupon removed."
          : "Coupon is back on the market.",
      );
    } catch (error) {
      // Someone else may have decided first; the reload below shows it.
      showError(error.message);
    }
    await load();
    setDeciding(null);
  };

  const list = reports?.tab === tab ? reports.list : null;
  const text = [type.body, { color: t.text }];
  const muted = [type.caption, { color: t.muted }];

  return (
    <Screen
      title="Reported coupons"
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
            title="Could not load the reports"
            text="Check your connection and try again."
            onRetry={load}
          />
        ) : list === null ? (
          <ListSkeleton />
        ) : list.length === 0 ? (
          <EmptyState
            icon="checkmark-done-outline"
            title={tab === "open" ? "Nothing to review" : "No decisions yet"}
            text={
              tab === "open"
                ? "Reported coupons wait here until you decide."
                : "Coupons you remove or keep are listed here."
            }
          />
        ) : (
          list.map((report) => (
            <Card key={report.id}>
              <Text style={[type.heading, { color: t.text }]}>
                {report.coupon.name}, {rupees(report.coupon.value)}
              </Text>
              <Text style={muted}>
                {[
                  report.coupon.category,
                  `expires ${new Date(report.coupon.expiryDate).toLocaleDateString()}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </Text>
              {report.coupon.details ? (
                <Text style={muted}>{report.coupon.details}</Text>
              ) : null}
              <View style={{ gap: space.xs, marginTop: space.sm }}>
                <Text style={[type.label, { color: t.text }]}>
                  {REASONS[report.reason] ?? report.reason}
                </Text>
                {report.note ? <Text style={text}>{report.note}</Text> : null}
                <Text style={muted}>{removals(report.sellerRemovals)}</Text>
              </View>
              {report.status === "open" ? (
                <View style={{ gap: space.sm, marginTop: space.sm }}>
                  <Text style={[type.label, { color: t.text }]}>
                    Take this coupon down?
                  </Text>
                  <View style={{ flexDirection: "row", gap: space.sm }}>
                    <Button
                      variant="danger"
                      label="Remove"
                      disabled={deciding !== null}
                      onPress={() => decide(report, "remove")}
                    />
                    <Button
                      variant="secondary"
                      label="Keep"
                      loading={deciding === report.id}
                      disabled={deciding !== null}
                      onPress={() => decide(report, "dismiss")}
                    />
                  </View>
                </View>
              ) : (
                <View
                  style={{ alignItems: "flex-start", marginTop: space.sm }}
                >
                  <Pill
                    label={report.status === "removed" ? "Removed" : "Kept"}
                    tone={report.status === "removed" ? "bad" : "good"}
                  />
                </View>
              )}
            </Card>
          ))
        )}
      </Page>
    </Screen>
  );
};

export default ReviewReportsScreen;
