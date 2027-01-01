// Voucher codes are sealed before they reach the database (AES-256-GCM). The key lives only in the
// host's environment, so a copy of the database shows no code. Losing the key loses the codes.
const crypto = require("crypto");
const { VOUCHER_KEY } = require("./config");

const PREFIX = "enc1:";
const key = Buffer.from(VOUCHER_KEY, "hex");

function seal(code) {
  if (code === null || code === undefined) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

// Rows written before encryption come back as they are; the migration seals them.
function open(stored) {
  if (!stored || !stored.startsWith(PREFIX)) return stored;
  const bytes = Buffer.from(stored.slice(PREFIX.length), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

const isSealed = (stored) => Boolean(stored?.startsWith(PREFIX));

module.exports = { seal, open, isSealed };
