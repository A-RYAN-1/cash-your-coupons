import React, { useCallback, useEffect, useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { decideCase, getCase, sendCaseMessage, withdrawCase } from "../api";
import { confirmAction, showError, showSuccess } from "../notify";
import {
  Button,
  CASE_REASONS,
  Card,
  CaseStatus,
  ErrorState,
  Field,
  ListSkeleton,
  Page,
  Screen,
  rupees,
} from "../ui";
import { space, type, useTheme } from "../theme";

const REASONS = Object.fromEntries(
  CASE_REASONS.map(([value, label]) => [value, label]),
);
const WHO = {
  you: "You",
  other: "Other person",
  opener: "Buyer or opener",
  support: "Support",
};
const DECIDED = {
  withdrawn: "The case was withdrawn",
  upheld: "Support upheld the case",
  rejected: "Support rejected the case",
};

const day = (date) =>
  new Date(date).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

// One line of the case: a message with who wrote it, or a centred change of status.
const Line = ({ event }) => {
  const t = useTheme();
  const muted = [type.caption, { color: t.muted }];
  if (DECIDED[event.kind]) {
    return (
      <View style={{ alignItems: "center", gap: space.xxs }}>
        <Text style={muted}>
          {DECIDED[event.kind]}, {day(event.createdAt)}
        </Text>
        {event.body ? (
          <Text style={[type.body, { color: t.text }]}>{event.body}</Text>
        ) : null}
      </View>
    );
  }
  const mine = event.from === "you";
  return (
    <Card
      style={{
        maxWidth: "85%",
        alignSelf: mine ? "flex-end" : "flex-start",
        backgroundColor: mine ? t.accentSoft : t.surface,
      }}
    >
      <Text style={[type.label, { color: t.text }]}>
        {WHO[event.from] ?? event.from}
      </Text>
      <Text style={[type.body, { color: t.text }]}>{event.body}</Text>
      <Text style={muted}>{day(event.createdAt)}</Text>
    </Card>
  );
};

// A case as both sides and an admin see it. The admin also gets the two decisions.
const CaseScreen = ({ navigation, route }) => {
  const { id } = route.params;
  const t = useTheme();
  const [kase, setKase] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setKase(await getCase(id));
      setFailed(false);
    } catch (error) {
      showError(error.message);
      setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    // Load on mount; state is set only after the request returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Every action ends with a reload, also after a failure: someone else may have closed the case.
  const act = async (call, done) => {
    setBusy(true);
    try {
      await call();
      setText("");
      if (done) showSuccess(done);
    } catch (error) {
      showError(error.message);
    }
    await load();
    setBusy(false);
  };

  const withdraw = async () => {
    if (
      !(await confirmAction(
        "Withdraw the case",
        "It closes for good and you cannot open another on this deal.",
        "Withdraw",
      ))
    )
      return;
    await act(() => withdrawCase(id), "Case withdrawn.");
  };

  const decide = async (decision) => {
    if (
      !(await confirmAction(
        decision === "uphold" ? "Uphold this case?" : "Reject this case?",
        "Both sides see your note. A decision cannot be changed.",
        decision === "uphold" ? "Uphold" : "Reject",
      ))
    )
      return;
    await act(() => decideCase(id, decision, text), "Case decided.");
  };

  const back = (
    <Button
      small
      variant="secondary"
      label="Back"
      onPress={() => navigation.goBack()}
    />
  );
  const muted = [type.caption, { color: t.muted }];

  return (
    <Screen title={kase?.ticket ?? "Case"} action={back}>
      <Page
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        {kase === null ? (
          failed ? (
            <ErrorState
              title="Could not load the case"
              text="Check your connection and try again."
              onRetry={load}
            />
          ) : (
            <ListSkeleton />
          )
        ) : (
          <>
            <Card>
              <Text style={[type.heading, { color: t.text }]}>
                {kase.coupon.name}, {rupees(kase.coupon.value)}
              </Text>
              <Text style={muted}>{REASONS[kase.reason] ?? kase.reason}</Text>
              <CaseStatus status={kase.status} />
              {kase.role === "admin" ? (
                <Text style={muted}>
                  Cases already upheld against the other side: {kase.strikes}
                </Text>
              ) : null}
            </Card>
            {kase.events.map((event, index) => (
              <Line key={index} event={event} />
            ))}
            {kase.status === "open" ? (
              <View style={{ gap: space.sm }}>
                <Field
                  label={kase.role === "admin" ? "Note" : "Message"}
                  value={text}
                  onChangeText={setText}
                  maxLength={500}
                />
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: space.sm,
                  }}
                >
                  <Button
                    label="Send"
                    disabled={busy || !text.trim()}
                    onPress={() => act(() => sendCaseMessage(id, text))}
                  />
                  {kase.role === "admin" ? (
                    <>
                      <Button
                        variant="secondary"
                        label="Uphold"
                        disabled={busy || !text.trim()}
                        onPress={() => decide("uphold")}
                      />
                      <Button
                        variant="danger"
                        label="Reject"
                        disabled={busy || !text.trim()}
                        onPress={() => decide("reject")}
                      />
                    </>
                  ) : null}
                  {kase.role === "opener" ? (
                    <Button
                      variant="secondary"
                      label="Withdraw the case"
                      disabled={busy}
                      onPress={withdraw}
                    />
                  ) : null}
                </View>
              </View>
            ) : null}
          </>
        )}
      </Page>
    </Screen>
  );
};

export default CaseScreen;
