// Applies database.sql (idempotent). Run: npm run migrate
const fs = require("fs");
const path = require("path");
const pool = require("./db");
const { seal, isSealed } = require("./vault");

(async () => {
  await pool.query(fs.readFileSync(path.join(__dirname, "database.sql"), "utf8"));
  // Codes saved before encryption are sealed once; running this again changes nothing.
  const { rows } = await pool.query(
    "SELECT id, voucher_code FROM coupons WHERE voucher_code IS NOT NULL"
  );
  const plain = rows.filter((row) => !isSealed(row.voucher_code));
  for (const row of plain) {
    await pool.query("UPDATE coupons SET voucher_code = $2 WHERE id = $1 AND voucher_code = $3", [
      row.id,
      seal(row.voucher_code),
      row.voucher_code,
    ]);
  }
  console.log(`migrations applied, ${plain.length} voucher codes sealed`);
  await pool.end();
})().catch((err) => {
  console.error("migration failed:", err.message);
  process.exit(1);
});
