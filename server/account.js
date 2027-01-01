// The account holder's own data: take a copy of it, or delete it.
const bcrypt = require("bcrypt");
const rateLimit = require("express-rate-limit");
const pool = require("./db");
const vault = require("./vault");
const { cancelOffersOn } = require("./exchanges");

// Their passwords are public, so a visitor must not be able to delete them.
const DEMO_EMAILS = ["seller-demo", "buyer-demo", "admin-demo"].map(
  (name) => `${name}@cashyourcoupons.app`
);

// Everything the service holds about one person. Other people in a deal are never identified.
const EXPORT = {
  profile:
    "SELECT email, name, gender, age, phone, address, dob, created_at FROM users WHERE id = $1",
  listings: `SELECT name, value, details, category, expiry_date, status, voucher_code, created_at
             FROM coupons WHERE seller_id = $1 ORDER BY created_at`,
  purchases: `SELECT p.coupon_name, p.coupon_value, c.voucher_code, p.created_at
              FROM purchases p JOIN coupons c ON c.id = p.coupon_id WHERE p.buyer_id = $1
              ORDER BY p.created_at`,
  sales:
    "SELECT coupon_name, coupon_value, created_at FROM purchases WHERE seller_id = $1 ORDER BY created_at",
  exchanges: `SELECT o.name AS offered, r.name AS requested, (e.offerer_id = $1) AS offered_by_me,
                     e.status, e.created_at, e.resolved_at
              FROM exchanges e JOIN coupons o ON o.id = e.offered_coupon_id
              JOIN coupons r ON r.id = e.requested_coupon_id
              WHERE $1 IN (e.offerer_id, e.owner_id) ORDER BY e.created_at`,
  ratingsGiven:
    "SELECT stars, note, created_at FROM ratings WHERE rater_id = $1 ORDER BY created_at",
  ratingsReceived:
    "SELECT stars, note, created_at FROM ratings WHERE rated_id = $1 ORDER BY created_at",
  reports: `SELECT c.name AS listing, r.reason, r.note, r.status, r.created_at
            FROM reports r JOIN coupons c ON c.id = r.coupon_id WHERE r.reporter_id = $1
            ORDER BY r.created_at`,
  cases: `SELECT number, reason, status, decision_note, created_at, resolved_at FROM cases
          WHERE $1 IN (opener_id, other_id) ORDER BY number`,
  caseMessages: `SELECT c.number AS case_number, e.kind, e.body, e.created_at FROM case_events e
                 JOIN cases c ON c.id = e.case_id WHERE e.author_id = $1 ORDER BY e.number`,
};

// Something an admin still has to decide would be left without one of its people.
const OPEN_MATTER = `
  SELECT 1 FROM cases WHERE status = 'open' AND $1 IN (opener_id, other_id)
  UNION ALL
  SELECT 1 FROM reports r JOIN coupons c ON c.id = r.coupon_id
  WHERE r.status = 'open' AND $1 IN (r.reporter_id, c.seller_id)`;

function registerAccountRoutes(app, { authenticate, fail, serverError }) {
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts, try again in a few minutes" },
  });

  app.get("/me/export", authenticate, limit, async (req, res) => {
    try {
      const data = {};
      for (const [key, query] of Object.entries(EXPORT)) {
        const { rows } = await pool.query(query, [req.user.id]);
        // The codes are the person's own, so the export carries them readable.
        for (const row of rows)
          if (row.voucher_code) row.voucher_code = vault.open(row.voucher_code);
        data[key] = key === "profile" ? rows[0] : rows;
      }
      res.setHeader("Content-Disposition", 'attachment; filename="cash-your-coupons-data.json"');
      res.json(data);
    } catch (err) {
      return serverError(req, res, err, "export data failed");
    }
  });

  // The row stays, emptied, because other people's purchases and swaps point at it.
  app.delete("/me", authenticate, limit, async (req, res) => {
    const password = req.body?.password;
    if (typeof password !== "string" || !password) return fail(res, 400, "Password is required");
    const id = req.user.id;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const found = await client.query(
        "SELECT email, password FROM users WHERE id = $1 FOR UPDATE",
        [id]
      );
      const user = found.rows[0];
      let problem = null;
      if (!user || !(await bcrypt.compare(password, user.password)))
        problem = [403, "Wrong password"];
      else if (DEMO_EMAILS.includes(user.email))
        problem = [403, "A demo account cannot be deleted"];
      else if ((await client.query(OPEN_MATTER, [id])).rowCount > 0)
        problem = [409, "A case or report is still open. Delete the account after it is decided"];
      if (problem) {
        await client.query("ROLLBACK");
        return fail(res, ...problem);
      }
      // Codes and details of listings nobody else holds are erased; a sold one belongs to its buyer.
      const listed = await client.query(
        "UPDATE coupons SET status = 'withdrawn' WHERE seller_id = $1 AND status = 'listed' RETURNING id",
        [id]
      );
      await cancelOffersOn(
        client,
        listed.rows.map((row) => row.id)
      );
      await client.query(
        `UPDATE coupons SET voucher_code = NULL, details = ''
         WHERE seller_id = $1 AND status IN ('withdrawn', 'removed')`,
        [id]
      );
      await client.query("UPDATE ratings SET note = '' WHERE rater_id = $1", [id]);
      await client.query("DELETE FROM password_resets WHERE user_id = $1", [id]);
      // An empty password hash never matches, and the raised version ends every session.
      await client.query(
        `UPDATE users SET email = 'deleted-' || id || '@deleted.invalid', password = '', name = '',
         gender = '', age = '', phone = '', address = '', dob = '', role = 'user',
         session_version = session_version + 1 WHERE id = $1`,
        [id]
      );
      await client.query("COMMIT");
      res.clearCookie("cyc-session", { httpOnly: true, sameSite: "strict", secure: req.secure });
      res.status(204).end();
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      return serverError(req, res, err, "delete account failed");
    } finally {
      client.release();
    }
  });
}

module.exports = { registerAccountRoutes };
