const CATEGORIES = [
  "Food",
  "Clothes",
  "Travel",
  "Electronics",
  "Online Gaming",
  "Beauty",
  "Health & Wellness",
  "Others",
];
const MAX_VALUE = 100000;
const MAX_CODE = 100;
const PROFILE_FIELDS = { name: 100, gender: 20, age: 3, phone: 20, address: 200, dob: 10 };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isObject = (body) => body !== null && typeof body === "object" && !Array.isArray(body);

function validateCredentials(body, { strictPassword = true } = {}) {
  if (!isObject(body)) return { error: "Request body must be a JSON object" };
  const { email, password } = body;
  if (typeof email !== "string" || email.length > 254 || !EMAIL.test(email.trim())) {
    return { error: "Enter a valid email address" };
  }
  if (typeof password !== "string" || password.length === 0 || password.length > 72) {
    return { error: "Password must be at most 72 characters" };
  }
  if (strictPassword && password.length < 8) {
    return { error: "Password must be at least 8 characters" };
  }
  return { email: email.trim().toLowerCase(), password };
}

const hasControlCharacter = (text) =>
  [...text].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127);

// Optional. Returns null when absent or blank, the trimmed code, or false when it is not valid.
function normalizeVoucherCode(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") return false;
  const code = raw.trim();
  if (code.length === 0) return null;
  if (code.length > MAX_CODE || hasControlCharacter(code)) {
    return false;
  }
  return code;
}

function validateCoupon(body, now = new Date()) {
  if (!isObject(body)) return { error: "Request body must be a JSON object" };
  const { name, value, details = "", category, expiryDate, voucherCode } = body;
  if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 100) {
    return { error: "Name is required and must be at most 100 characters" };
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > MAX_VALUE) {
    return { error: `Value must be a number above 0 and at most ${MAX_VALUE}` };
  }
  if (typeof details !== "string" || details.length > 500) {
    return { error: "Details must be at most 500 characters" };
  }
  if (!CATEGORIES.includes(category)) {
    return { error: `Category must be one of: ${CATEGORIES.join(", ")}` };
  }
  const code = normalizeVoucherCode(voucherCode);
  if (code === false) {
    return {
      error: `Voucher code must be 1 to ${MAX_CODE} visible characters, without line breaks`,
    };
  }
  const expiry = typeof expiryDate === "string" ? new Date(expiryDate) : null;
  if (!expiry || Number.isNaN(expiry.getTime())) {
    return { error: "Expiry date must be an ISO date" };
  }
  if (expiry <= now) return { error: "Expiry date must be in the future" };
  return {
    value: {
      name: name.trim(),
      value: Math.round(value * 100) / 100,
      details: details.trim(),
      category,
      voucherCode: code,
      expiryDate: expiry.toISOString(),
    },
  };
}

function validateProfile(body) {
  if (!isObject(body)) return { error: "Request body must be a JSON object" };
  const value = {};
  for (const [field, max] of Object.entries(PROFILE_FIELDS)) {
    const raw = body[field] === undefined || body[field] === null ? "" : body[field];
    if (typeof raw !== "string" || raw.length > max) {
      return { error: `${field} must be text of at most ${max} characters` };
    }
    value[field] = raw.trim();
  }
  return { value };
}

const parseId = (raw) => (typeof raw === "string" && UUID.test(raw) ? raw.toLowerCase() : null);

// A rating belongs to one purchase or one swap; stars are whole numbers from 1 to 5.
function validateRating(body) {
  if (!isObject(body)) return { error: "Request body must be a JSON object" };
  const { purchaseId, exchangeId, stars, note = "" } = body;
  if ((purchaseId === undefined) === (exchangeId === undefined)) {
    return { error: "Send either purchaseId or exchangeId" };
  }
  const deal = purchaseId === undefined ? "exchangeId" : "purchaseId";
  const dealId = parseId(body[deal]);
  if (!dealId) return { error: `Invalid ${deal}` };
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return { error: "Stars must be a whole number from 1 to 5" };
  }
  if (typeof note !== "string" || note.trim().length > 200 || hasControlCharacter(note.trim())) {
    return { error: "Note must be one line of at most 200 characters" };
  }
  return { value: { deal, dealId, stars, note: note.trim() } };
}

const REPORT_REASONS = ["fake", "used", "wrong", "offensive", "other"];

function validateReport(body) {
  if (!isObject(body)) return { error: "Request body must be a JSON object" };
  const { reason, note = "" } = body;
  if (!REPORT_REASONS.includes(reason)) {
    return { error: `Reason must be one of: ${REPORT_REASONS.join(", ")}` };
  }
  if (typeof note !== "string" || note.trim().length > 200 || hasControlCharacter(note.trim())) {
    return { error: "Note must be one line of at most 200 characters" };
  }
  return { value: { reason, note: note.trim() } };
}

const CASE_REASONS = ["invalid_code", "used", "expired", "not_as_described", "other"];

// One line of what happened, a message or a decision; all of them have to say something.
function validateCaseText(body, field = "text") {
  const raw = isObject(body) ? body[field] : undefined;
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text || text.length > 500 || hasControlCharacter(text)) {
    return { error: `${field} must be one line of 1 to 500 characters` };
  }
  return { value: { text } };
}

// A case belongs to one purchase or one swap.
function validateCase(body) {
  if (!isObject(body)) return { error: "Request body must be a JSON object" };
  const { purchaseId, exchangeId, reason } = body;
  if ((purchaseId === undefined) === (exchangeId === undefined)) {
    return { error: "Send either purchaseId or exchangeId" };
  }
  const deal = purchaseId === undefined ? "exchangeId" : "purchaseId";
  const dealId = parseId(body[deal]);
  if (!dealId) return { error: `Invalid ${deal}` };
  if (!CASE_REASONS.includes(reason)) {
    return { error: `Reason must be one of: ${CASE_REASONS.join(", ")}` };
  }
  const note = validateCaseText(body, "note");
  if (note.error) return note;
  return { value: { deal, dealId, reason, note: note.value.text } };
}

module.exports = {
  validateCase,
  validateCaseText,
  CATEGORIES,
  validateCredentials,
  validateCoupon,
  validateProfile,
  validateRating,
  validateReport,
  parseId,
  hasControlCharacter,
};
