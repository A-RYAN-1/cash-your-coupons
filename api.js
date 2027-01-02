// The one place the app talks to the backend. Every screen calls these functions and nothing
// else, so the session lives here: a token in AsyncStorage on the phone, an httpOnly cookie on the
// web build (its API_URL is the same-origin "/api" proxy in vercel.json, so no script reads it).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./config";

const TOKEN_KEY = "cyc-token";

// shortcut: the web dev server points at an absolute API_URL and keeps the token, like the phone.
const cookieSession = API_URL.startsWith("/");

let token = null;
let signedIn = false;
const listeners = new Set();

const announce = () => listeners.forEach((listener) => listener(signedIn));

async function setToken(value) {
  token = cookieSession ? null : value;
  signedIn = value !== null;
  if (cookieSession) {
    // Clear the cookie on the server; it cannot be removed from script.
    if (!signedIn) await fetch(`${API_URL}/auth/logout`, { method: "POST" }).catch(() => {});
  } else if (value) await AsyncStorage.setItem(TOKEN_KEY, value);
  else await AsyncStorage.removeItem(TOKEN_KEY);
  announce();
}

// Call once at startup: restores a saved login and tells the listeners.
export async function restoreSession() {
  if (cookieSession) {
    // The cookie is invisible to script: ask the server whether it still holds a session.
    signedIn = (await fetch(`${API_URL}/me`).catch(() => null))?.ok === true;
  } else {
    token = await AsyncStorage.getItem(TOKEN_KEY);
    signedIn = token !== null;
  }
  announce();
  return signedIn;
}

export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function request(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Check your connection and try again.");
  }
  if (response.status === 401 && signedIn) {
    // The saved login expired or was revoked: drop it so the app returns to the login screen.
    await setToken(null);
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export async function login(email, password) {
  const data = await request("/auth/login", { method: "POST", body: { email, password } });
  await setToken(data.token);
  return data.user;
}

// Creates the account and signs in, so there is no separate "now log in" step.
export async function register(email, password) {
  const data = await request("/auth/register", { method: "POST", body: { email, password } });
  await setToken(data.token);
  return data.user;
}

export const logout = () => setToken(null);

// Password recovery: a code is mailed, then traded for a new password. Neither signs in.
export const requestResetCode = (email) =>
  request("/auth/forgot", { method: "POST", body: { email } });
export const resetPassword = (email, code, password) =>
  request("/auth/reset", { method: "POST", body: { email, code, password } });

export const getProfile = () => request("/me");
export const saveProfile = (profile) => request("/me", { method: "PUT", body: profile });

// The account holder's own data: a full copy, or deletion, which also ends the session here.
export const exportData = () => request("/me/export");
export const deleteAccount = async (password) => {
  await request("/me", { method: "DELETE", body: { password } });
  await logout();
};

// Other people's listings, soonest expiry first. With a category and/or a value, a listing
// matches when it has either one.
export function listCoupons({ category, value } = {}) {
  const params = [];
  if (category) params.push(`category=${encodeURIComponent(category)}`);
  if (value) params.push(`value=${encodeURIComponent(value)}`);
  return request(`/coupons${params.length > 0 ? `?${params.join("&")}` : ""}`);
}

export const listMyCoupons = () => request("/coupons/mine");
export const createCoupon = (coupon) => request("/coupons", { method: "POST", body: coupon });
// A category suggestion for the Sell form; the seller confirms or changes it.
// Reads a screenshot ({ image }) or a pasted message ({ text }) into Sell form fields.
export const readCoupon = (body) => request("/coupons/extract", { method: "POST", body });
export const suggestCategory = (name, details) =>
  request("/coupons/suggest", { method: "POST", body: { name, details } });
export const withdrawCoupon = (id) => request(`/coupons/${id}`, { method: "DELETE" });
export const buyCoupon = (id) => request(`/coupons/${id}/buy`, { method: "POST" });
export const listPurchases = () => request("/purchases");
export const listSales = () => request("/sales");

// Rates the other side of a finished deal: { purchaseId } or { exchangeId }, stars and a note.
export const rateDeal = (rating) => request("/ratings", { method: "POST", body: rating });
export const sellerRatings = (sellerId) => request(`/sellers/${sellerId}/ratings`);

export const listExchanges = () => request("/exchanges");
export const offerExchange = (offeredCouponId, requestedCouponId) =>
  request("/exchanges", { method: "POST", body: { offeredCouponId, requestedCouponId } });
export const acceptExchange = (id) => request(`/exchanges/${id}/accept`, { method: "POST" });
export const declineExchange = (id) => request(`/exchanges/${id}/decline`, { method: "POST" });
export const cancelExchange = (id) => request(`/exchanges/${id}/cancel`, { method: "POST" });
// How often sellers kept the suggested category on real listings, with the recent changes.
export const suggestionSummary = () => request("/coupons/suggestions/summary");

// A report hides the listing until an admin decides. The admin calls answer 403 to everyone else.
export const reportCoupon = (id, report) =>
  request(`/coupons/${id}/report`, { method: "POST", body: report });
export const listReports = (status) =>
  request(`/admin/reports${status === "closed" ? "?status=closed" : ""}`);
export const decideReport = (id, decision) =>
  request(`/admin/reports/${id}/${decision}`, { method: "POST" });

// A problem with a finished deal. Both sides and an admin read and write one case.
export const openCase = (problem) => request("/cases", { method: "POST", body: problem });
export const listCases = () => request("/cases");
export const getCase = (id) => request(`/cases/${id}`);
export const sendCaseMessage = (id, text) =>
  request(`/cases/${id}/messages`, { method: "POST", body: { text } });
export const withdrawCase = (id) => request(`/cases/${id}/withdraw`, { method: "POST" });
export const listAllCases = (status) =>
  request(`/admin/cases${status === "closed" ? "?status=closed" : ""}`);
export const decideCase = (id, decision, text) =>
  request(`/admin/cases/${id}/${decision}`, { method: "POST", body: { text } });
