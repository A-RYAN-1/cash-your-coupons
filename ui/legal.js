import { Linking, Platform } from "react-native";

// The help, terms and privacy pages are plain files in public/, readable without signing in.
const SITE = "https://cash-your-coupons.vercel.app";

export const openPage = (name) =>
  Linking.openURL(`${Platform.OS === "web" ? "" : SITE}/${name}.html`);

export const LEGAL_PAGES = [
  ["help", "Help and contact", "help-circle-outline"],
  ["terms", "Terms of use", "document-text-outline"],
  ["privacy", "Privacy", "shield-checkmark-outline"],
];
