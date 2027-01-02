import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { readCoupon } from "../api";
import { radius, space, type, useTheme } from "../theme";
import { Button, Field } from "./core";

// The API takes a 2 MB body.
const MAX_IMAGE = 1.9 * 1024 * 1024;

// Starts the Sell form from a screenshot or a pasted message. Nothing is listed from here.
export const CouponImport = ({ onRead }) => {
  const t = useTheme();
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [picture, setPicture] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const read = async (body, uri) => {
    setBusy(true);
    setNote("Reading...");
    try {
      const fields = await readCoupon(body);
      const found = fields.name || fields.value || fields.code || fields.expiryDate;
      const read = [
        fields.name,
        fields.value && `worth Rs ${fields.value}`,
        fields.code && `code ${fields.code}`,
        fields.expiryDate && `expires ${fields.expiryDate.split("-").reverse().join("-")}`,
      ].filter(Boolean);
      setNote(
        found
          ? `Read: ${read.join(", ")}. Check each one on the three steps.`
          : "No coupon found. Type the details below.",
      );
      if (found) onRead(fields);
      setPicture(uri || "");
    } catch (error) {
      setNote(error.message);
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.5 });
    if (result.canceled) return;
    const { base64, mimeType = "image/jpeg", uri } = result.assets[0];
    const image = `data:${mimeType};base64,${base64}`;
    if (!/^image\/(png|jpeg|webp)$/.test(mimeType) || image.length > MAX_IMAGE) {
      setNote("Use a PNG, JPEG or WebP picture under 1.4 MB, such as a screenshot.");
      return;
    }
    read({ image }, uri);
  };

  return (
    <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }]}>
      <Text style={[type.label, { color: t.text }]}>Fill this from your coupon</Text>
      {picture ? (
        <Image
          source={{ uri: picture }}
          style={[styles.picture, { backgroundColor: t.surfaceAlt }]}
          resizeMode="contain"
          accessibilityLabel="Your coupon picture"
        />
      ) : null}
      <Button label="Choose a screenshot" onPress={pick} loading={busy} />
      <Button
        label="Paste the message"
        variant="secondary"
        onPress={() => setPasting(!pasting)}
        disabled={busy}
      />
      {pasting ? (
        <>
          <Field label="Coupon message" value={text} onChangeText={setText} multiline maxLength={2000} />
          <Button
            label="Read message"
            variant="secondary"
            onPress={() => read({ text })}
            disabled={busy || !text.trim()}
          />
        </>
      ) : null}
      <Text style={[type.caption, { color: t.muted }]} accessibilityLiveRegion="polite">
        {note || "It is sent to an AI service to be read and is not saved. Or type the details below."}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  picture: { height: 160, borderRadius: radius.md },
});
