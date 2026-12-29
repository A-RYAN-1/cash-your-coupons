/* global Blob, URL, document */
import { Platform, Share } from "react-native";

// The browser downloads the file; a phone opens the share sheet with the same text.
export async function saveJson(name, data) {
  const text = JSON.stringify(data, null, 2);
  if (Platform.OS !== "web") return Share.share({ title: name, message: text });
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
