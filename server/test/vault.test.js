const test = require("node:test");
const assert = require("node:assert");
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://unused";
process.env.JWT_SECRET = process.env.JWT_SECRET || "t".repeat(40);
process.env.VOUCHER_KEY = process.env.VOUCHER_KEY || "0".repeat(64);
const { seal, open } = require("../vault");

test("a code is unreadable when stored, comes back whole, and tampering fails", () => {
  const stored = seal("PZ200-₹XQ7M");
  assert.ok(stored.startsWith("enc1:") && !stored.includes("PZ200"));
  assert.notStrictEqual(seal("PZ200-₹XQ7M"), stored);
  assert.strictEqual(open(stored), "PZ200-₹XQ7M");
  const bytes = Buffer.from(stored.slice(5), "base64");
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => open("enc1:" + bytes.toString("base64")));
});

test("no code stays no code, and an older plain row still reads", () => {
  assert.strictEqual(seal(null), null);
  assert.strictEqual(open(null), null);
  assert.strictEqual(open("PLAIN-1"), "PLAIN-1");
});
