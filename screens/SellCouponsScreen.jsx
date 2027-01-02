import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { createCoupon, suggestCategory } from "../api";
import { showError, showSuccess } from "../notify";
import {
  Button,
  ChipRow,
  CouponCard,
  CouponImport,
  Field,
  Page,
  Screen,
  Stepper,
  Tile,
} from "../ui";
import { space, type, useTheme } from "../theme";

export const CATEGORIES = [
  "Food",
  "Clothes",
  "Travel",
  "Electronics",
  "Online Gaming",
  "Beauty",
  "Health & Wellness",
  "Others",
];

const pad = (n) => String(n).padStart(2, "0");
const formatDate = (date) =>
  `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;

// "In 1 week" style shortcuts for the common expiry windows.
const SHORTCUTS = [
  { label: "1 week", days: 7 },
  { label: "1 month", days: 30 },
  { label: "3 months", days: 90 },
];

const parseDate = (text) => {
  const [day, month, year] = text.split("-").map(Number);
  if (
    !day ||
    !month ||
    !year ||
    month > 12 ||
    day > 31 ||
    year < 2025 ||
    year > 2100
  )
    return null;
  const date = new Date(year, month - 1, day, 23, 59, 59);
  if (date.getMonth() !== month - 1) return null;
  return date > new Date() ? date : null;
};

const STEPS = ["Coupon", "Price", "Review"];

const SellCouponsScreen = () => {
  const t = useTheme();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [details, setDetails] = useState("");
  const [category, setCategory] = useState("");
  const [expiry, setExpiry] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [listed, setListed] = useState(0);
  const [suggesting, setSuggesting] = useState(false);
  // The category the model proposed (only when it had a real clue), sent with the listing.
  const [suggested, setSuggested] = useState("");
  const [hint, setHint] = useState("");

  // Fills the category chip from the name and details; the seller can still pick another.
  const suggest = async () => {
    if (!name.trim()) {
      showError("Enter the brand or coupon name first.");
      return;
    }
    setSuggesting(true);
    try {
      const result = await suggestCategory(name.trim(), details.trim());
      setCategory(result.category);
      setSuggested(result.confidence === 0 ? "" : result.category);
      setHint(
        result.confidence === 0
          ? "No clue in the text, so this is a default. Pick the right category."
          : `Suggested from the name and details (${Math.round(result.confidence * 100)}% sure). Change it if it is wrong.`,
      );
    } catch (error) {
      showError(error.message);
    } finally {
      setSuggesting(false);
    }
  };

  // What was read only fills the form; a field that was not found keeps what is there.
  const fill = (read) => {
    if (read.name) setName(read.name);
    if (read.category) setCategory(read.category);
    if (read.code) setVoucherCode(read.code);
    if (read.value) setDetails(`Worth Rs ${read.value}`);
    if (read.expiryDate) setExpiry(read.expiryDate.split("-").reverse().join("-"));
    setHint("");
  };

  // Each step checks only its own fields, so the seller is told what is missing where it is.
  const next = () => {
    if (step === 0 && (!name.trim() || !category)) {
      showError("Enter the brand or coupon name and pick a category.");
      return;
    }
    if (step === 1) {
      if (!(parseFloat(value) > 0)) {
        showError("Enter a price above zero.");
        return;
      }
      if (!parseDate(expiry)) {
        showError(
          "Enter a future expiry date as DD-MM-YYYY, for example 11-04-2027.",
        );
        return;
      }
    }
    setStep(step + 1);
  };

  const submit = async () => {
    if (!name.trim() || !value || !details.trim() || !category || !expiry) {
      showError("Fill in every field before listing the coupon.");
      return;
    }
    const price = parseFloat(value);
    if (!(price > 0)) {
      showError("Enter a price above zero.");
      return;
    }
    const date = parseDate(expiry);
    if (!date) {
      showError(
        "Enter a future expiry date as DD-MM-YYYY, for example 11-04-2027.",
      );
      return;
    }
    setBusy(true);
    try {
      await createCoupon({
        name: name.trim(),
        value: price,
        details: details.trim(),
        expiryDate: date.toISOString(),
        category,
        voucherCode: voucherCode.trim() || undefined,
        suggestedCategory: suggested || undefined,
      });
      setName("");
      setValue("");
      setDetails("");
      setCategory("");
      setSuggested("");
      setHint("");
      setExpiry("");
      setVoucherCode("");
      setStep(0);
      setListed((n) => n + 1);
      showSuccess("Your coupon is listed. Find it under Orders, Selling.");
    } catch (error) {
      showError(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Sell" subtitle="List a coupon you will not use">
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Page>
          <Stepper steps={STEPS} current={step} />

          {/* Stays mounted so the picture is still there after Back. */}
          <View style={step === 0 ? null : styles.hidden}>
            <CouponImport key={listed} onRead={fill} />
          </View>

          {step === 0 ? (
            <>
              <View style={styles.preview}>
                <Tile name={name || "Brand"} category={category} size="lg" />
                <Text style={[type.caption, { color: t.muted }]}>
                  This is how your brand tile looks to buyers.
                </Text>
              </View>
              <Field
                label="Brand or coupon name"
                value={name}
                onChangeText={setName}
                placeholder="Swiggy, Myntra, Amazon"
                maxLength={80}
              />
              <View style={styles.group}>
                <Text style={[type.label, { color: t.text }]}>Category</Text>
                <ChipRow
                  options={CATEGORIES}
                  value={category}
                  onChange={(next) => {
                    setCategory(next);
                    setHint("");
                  }}
                />
                <Button
                  label="Suggest category"
                  variant="secondary"
                  small
                  onPress={suggest}
                  loading={suggesting}
                />
                {hint ? (
                  <Text style={[type.caption, { color: t.muted }]}>{hint}</Text>
                ) : null}
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <Field
                label="Price (INR)"
                hint="What a buyer pays you. Pick a price below the coupon's face value so it sells."
                value={value}
                onChangeText={setValue}
                keyboardType="decimal-pad"
                placeholder="250"
              />
              <View style={styles.group}>
                <Field
                  label="Expiry date"
                  value={expiry}
                  onChangeText={setExpiry}
                  placeholder="DD-MM-YYYY"
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />
                <ChipRow
                  options={SHORTCUTS.map((s) => s.label)}
                  value=""
                  onChange={(label) => {
                    const days = SHORTCUTS.find((s) => s.label === label).days;
                    setExpiry(
                      formatDate(
                        new Date(Date.now() + days * 24 * 60 * 60 * 1000),
                      ),
                    );
                  }}
                />
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Field
                label="Details"
                value={details}
                onChangeText={setDetails}
                multiline
                placeholder="What it gives, minimum order, terms"
                maxLength={500}
              />
              <Field
                label="Voucher code (optional)"
                hint="Buyers see this only after they pay. It is never shown in the listing."
                value={voucherCode}
                onChangeText={setVoucherCode}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="The code the buyer will redeem"
                maxLength={100}
              />
              <Text style={[type.label, { color: t.text }]}>
                How buyers will see it
              </Text>
              <CouponCard
                coupon={{
                  name: name.trim() || "Your coupon",
                  value: parseFloat(value) || 0,
                  details: details.trim(),
                  category,
                  expiryDate: (parseDate(expiry) || new Date()).toISOString(),
                  hasCode: Boolean(voucherCode.trim()),
                }}
              />
            </>
          ) : null}

          <View style={styles.nav}>
            {step > 0 ? (
              <Button
                label="Back"
                variant="secondary"
                onPress={() => setStep(step - 1)}
                disabled={busy}
              />
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button label="Next" onPress={next} />
            ) : (
              <Button label="List coupon" onPress={submit} loading={busy} />
            )}
          </View>
        </Page>
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { display: "none" },
  group: { gap: space.sm },
  preview: { alignItems: "center", gap: space.sm, paddingVertical: space.sm },
  nav: { flexDirection: "row", gap: space.sm, justifyContent: "flex-end" },
});

export default SellCouponsScreen;
