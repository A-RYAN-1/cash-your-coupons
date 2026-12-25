// Reports and moderation. A report takes the listing out of the market ('reported') until an admin
// removes it or puts it back, so browse, buy and swap, which all ask for 'listed', need no change.
// Lock order is the one in exchanges.js: the coupon first, then everything that hangs off it.
const pool = require("./db");
const { parseId, validateReport } = require("./validation");
const { cancelOffersOn } = require("./exchanges");

const MAX_REPORTS_PER_DAY = 5;

const DECISIONS = {
  remove: { report: "removed", coupon: "removed" },
  dismiss: { report: "dismissed", coupon: "listed" },
};

const toReport = (row) => ({
  id: row.id,
  reason: row.reason,
  note: row.note,
  status: row.status,
  createdAt: row.created_at,
  resolvedAt: row.resolved_at,
  coupon: {
    id: row.coupon_id,
    name: row.name,
    value: row.value,
    details: row.details,
    category: row.category,
    expiryDate: row.expiry_date,
  },
  sellerId: row.seller_id,
  sellerRemovals: row.seller_removals,
});

function registerReportRoutes(app, { authenticate, fail, serverError }) {
  // Read on every request, so taking the role away works at once.
  const requireAdmin = async (req, res, next) => {
    try {
      const found = await pool.query("SELECT role FROM users WHERE id = $1", [req.user.id]);
      if (found.rows[0]?.role !== "admin") return fail(res, 403, "Admins only");
      next();
    } catch (err) {
      return serverError(req, res, err, "admin check failed");
    }
  };

  // Runs `work` in one transaction; it returns a [status, error] pair to roll back, or nothing.
  const inTransaction = async (req, res, what, work) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const problem = await work(client);
      await client.query(problem ? "ROLLBACK" : "COMMIT");
      if (problem) return fail(res, problem[0], problem[1]);
      return res.status(204).end();
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      if (err.code === "23505") return fail(res, 409, "You already reported this coupon");
      return serverError(req, res, err, what);
    } finally {
      client.release();
    }
  };

  app.post("/coupons/:id/report", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid coupon id");
    const { error, value } = validateReport(req.body);
    if (error) return fail(res, 400, error);
    return inTransaction(req, res, "report coupon failed", async (client) => {
      const found = await client.query(
        "SELECT seller_id, status FROM coupons WHERE id = $1 FOR UPDATE",
        [id]
      );
      const coupon = found.rows[0];
      if (!coupon || coupon.status !== "listed") return [404, "Coupon is no longer available"];
      if (coupon.seller_id === req.user.id) return [403, "You cannot report your own coupon"];
      // Locks the reporter, so parallel reports cannot slip past the daily limit.
      await client.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [req.user.id]);
      const recent = await client.query(
        `SELECT count(*)::int AS n FROM reports
         WHERE reporter_id = $1 AND created_at > now() - interval '1 day'`,
        [req.user.id]
      );
      if (recent.rows[0].n >= MAX_REPORTS_PER_DAY) {
        return [429, "You have sent many reports today, try again tomorrow"];
      }
      await client.query(
        "INSERT INTO reports (coupon_id, reporter_id, reason, note) VALUES ($1, $2, $3, $4)",
        [id, req.user.id, value.reason, value.note]
      );
      await client.query("UPDATE coupons SET status = 'reported' WHERE id = $1", [id]);
    });
  });

  // Open reports, oldest first, or with ?status=closed the last decisions. The reporter is not
  // named and the voucher code is never part of it.
  app.get("/admin/reports", authenticate, requireAdmin, async (req, res) => {
    const closed = req.query.status === "closed";
    try {
      const result = await pool.query(
        `SELECT r.id, r.reason, r.note, r.status, r.created_at, r.resolved_at, r.coupon_id,
                c.name, c.value, c.details, c.category, c.expiry_date, c.seller_id,
                (SELECT count(*)::int FROM coupons
                 WHERE seller_id = c.seller_id AND status = 'removed') AS seller_removals
         FROM reports r JOIN coupons c ON c.id = r.coupon_id
         WHERE ${closed ? "r.status <> 'open' ORDER BY r.resolved_at DESC" : "r.status = 'open' ORDER BY r.created_at ASC"}, r.id ASC
         LIMIT 100`
      );
      res.json(result.rows.map(toReport));
    } catch (err) {
      return serverError(req, res, err, "list reports failed");
    }
  });

  app.post("/admin/reports/:id/:decision", authenticate, requireAdmin, async (req, res) => {
    const id = parseId(req.params.id);
    const decision = Object.hasOwn(DECISIONS, req.params.decision)
      ? DECISIONS[req.params.decision]
      : null;
    if (!id || !decision) return fail(res, 400, "Invalid report id or decision");
    return inTransaction(req, res, "decide report failed", async (client) => {
      const locked = await client.query(
        "SELECT id FROM coupons WHERE id = (SELECT coupon_id FROM reports WHERE id = $1) FOR UPDATE",
        [id]
      );
      if (locked.rowCount === 0) return [404, "Report not found"];
      const closed = await client.query(
        `UPDATE reports SET status = $2, resolved_at = now(), resolved_by = $3
         WHERE id = $1 AND status = 'open'`,
        [id, decision.report, req.user.id]
      );
      if (closed.rowCount === 0) return [409, "This report is already decided"];
      const couponId = locked.rows[0].id;
      await client.query("UPDATE coupons SET status = $2 WHERE id = $1", [
        couponId,
        decision.coupon,
      ]);
      if (decision.coupon === "removed") await cancelOffersOn(client, [couponId]);
    });
  });
}

module.exports = { registerReportRoutes };
