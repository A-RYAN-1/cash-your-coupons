// A problem with a finished deal: a numbered case that both sides can write on until an admin
// upholds or rejects it. No money moves here, so an upheld case is a strike on the other side.
// Only the two sides and an admin can read a case, and neither side is named to the other.
const pool = require("./db");
const { createGuards } = require("./guards");
const { parseId, validateCase, validateCaseText } = require("./validation");

const CASE_WINDOW_DAYS = 30;
const MAX_CASES_PER_DAY = 5;
const MAX_MESSAGES_PER_SIDE = 20;
const DECISIONS = { uphold: "upheld", reject: "rejected" };

// The deal as the opener sees it: who is on the other side and which coupon they received. A
// seller of a sale received no coupon, so they cannot open a case on it.
const DEAL = {
  purchaseId: `
    SELECT seller_id AS other_id, coupon_id, created_at AS done_at
    FROM purchases WHERE id = $1 AND buyer_id = $2`,
  exchangeId: `
    SELECT CASE WHEN offerer_id = $2::uuid THEN owner_id ELSE offerer_id END AS other_id,
           CASE WHEN offerer_id = $2::uuid THEN requested_coupon_id
                ELSE offered_coupon_id END AS coupon_id,
           resolved_at AS done_at
    FROM exchanges
    WHERE id = $1 AND status = 'accepted' AND $2::uuid IN (offerer_id, owner_id)`,
};

const CASE_SELECT = `
  SELECT k.*, c.name, c.value,
         (SELECT count(*)::int FROM cases WHERE other_id = k.other_id AND status = 'upheld')
           AS strikes
  FROM cases k JOIN coupons c ON c.id = k.coupon_id`;

const roleOf = (row, userId) => {
  if (row.opener_id === userId) return "opener";
  return row.other_id === userId ? "other" : "admin";
};

const toCase = (row, role) => ({
  id: row.id,
  ticket: `CYC-${row.number}`,
  purchaseId: row.purchase_id,
  exchangeId: row.exchange_id,
  coupon: { id: row.coupon_id, name: row.name, value: row.value },
  reason: row.reason,
  status: row.status,
  role,
  decisionNote: row.decision_note,
  createdAt: row.created_at,
  resolvedAt: row.resolved_at,
  // How many cases were already upheld against the other side; for the admin only.
  ...(role === "admin" ? { strikes: row.strikes } : {}),
});

// Who wrote a line, seen by the reader: themselves, the other side or support.
const toEvent = (event, kase, userId) => {
  let from = "support";
  if (!event.from_admin) {
    if (event.author_id === userId) from = "you";
    else if (userId === kase.opener_id || userId === kase.other_id) from = "other";
    else from = event.author_id === kase.opener_id ? "opener" : "other";
  }
  return { kind: event.kind, from, body: event.body, createdAt: event.created_at };
};

const addEvent = (db, caseId, authorId, kind, body, fromAdmin = false) =>
  db.query(
    `INSERT INTO case_events (case_id, author_id, kind, body, from_admin)
     VALUES ($1, $2, $3, $4, $5)`,
    [caseId, authorId, kind, body, fromAdmin]
  );

const lockCase = async (db, id) => {
  const found = await db.query("SELECT * FROM cases WHERE id = $1 FOR UPDATE", [id]);
  return found.rows[0];
};

const isSide = (kase, userId) => kase.opener_id === userId || kase.other_id === userId;

function registerCaseRoutes(app, { authenticate, fail, serverError }) {
  const { requireAdmin, inTransaction } = createGuards({ fail, serverError });

  app.post("/cases", authenticate, async (req, res) => {
    const { error, value } = validateCase(req.body);
    if (error) return fail(res, 400, error);
    return inTransaction(
      req,
      res,
      "open case failed",
      async (client) => {
        const found = await client.query(DEAL[value.deal], [value.dealId, req.user.id]);
        const deal = found.rows[0];
        if (!deal) return [404, "Deal not found or not yours to report"];
        if (Date.now() - new Date(deal.done_at) > CASE_WINDOW_DAYS * 86400000) {
          return [409, `A problem can be reported for ${CASE_WINDOW_DAYS} days after the deal`];
        }
        // Locks the opener, so parallel requests cannot slip past the daily limit.
        await client.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [req.user.id]);
        const recent = await client.query(
          `SELECT count(*)::int AS n FROM cases
           WHERE opener_id = $1 AND created_at > now() - interval '1 day'`,
          [req.user.id]
        );
        if (recent.rows[0].n >= MAX_CASES_PER_DAY) {
          return [429, "You have opened many cases today, try again tomorrow"];
        }
        const column = value.deal === "purchaseId" ? "purchase_id" : "exchange_id";
        const inserted = await client.query(
          `INSERT INTO cases (${column}, coupon_id, opener_id, other_id, reason)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [value.dealId, deal.coupon_id, req.user.id, deal.other_id, value.reason]
        );
        const { id } = inserted.rows[0];
        await addEvent(client, id, req.user.id, "opened", value.note);
        const made = await client.query(`${CASE_SELECT} WHERE k.id = $1`, [id]);
        return { status: 201, send: toCase(made.rows[0], "opener") };
      },
      "You already opened a case on this deal"
    );
  });

  // The signed-in user's cases, on either side, open ones first.
  app.get("/cases", authenticate, async (req, res) => {
    try {
      const result = await pool.query(
        `${CASE_SELECT} WHERE k.opener_id = $1 OR k.other_id = $1
         ORDER BY (k.status = 'open') DESC, k.created_at DESC, k.id ASC LIMIT 100`,
        [req.user.id]
      );
      res.json(result.rows.map((row) => toCase(row, roleOf(row, req.user.id))));
    } catch (err) {
      return serverError(req, res, err, "list cases failed");
    }
  });

  app.get("/cases/:id", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid case id");
    try {
      const found = await pool.query(
        `${CASE_SELECT} WHERE k.id = $1 AND ($2::uuid IN (k.opener_id, k.other_id)
           OR admin_sees($2::uuid, k.opener_id, k.other_id))`,
        [id, req.user.id]
      );
      // Someone else's case answers like a missing one.
      const row = found.rows[0];
      if (!row) return fail(res, 404, "Case not found");
      const events = await pool.query(
        `SELECT author_id, kind, body, from_admin, created_at FROM case_events
         WHERE case_id = $1 ORDER BY number ASC`,
        [id]
      );
      res.json({
        ...toCase(row, roleOf(row, req.user.id)),
        events: events.rows.map((event) => toEvent(event, row, req.user.id)),
      });
    } catch (err) {
      return serverError(req, res, err, "load case failed");
    }
  });

  app.post("/cases/:id/messages", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid case id");
    const { error, value } = validateCaseText(req.body);
    if (error) return fail(res, 400, error);
    return inTransaction(req, res, "case message failed", async (client) => {
      const kase = await lockCase(client, id);
      if (!kase) return [404, "Case not found"];
      const side = isSide(kase, req.user.id);
      if (!side) {
        const found = await client.query("SELECT admin_sees($1, $2, $3) AS sees", [
          req.user.id,
          kase.opener_id,
          kase.other_id,
        ]);
        if (!found.rows[0].sees) return [404, "Case not found"];
      }
      if (kase.status !== "open") return [409, "This case is closed"];
      if (side) {
        const sent = await client.query(
          `SELECT count(*)::int AS n FROM case_events
           WHERE case_id = $1 AND author_id = $2 AND kind = 'message'`,
          [id, req.user.id]
        );
        if (sent.rows[0].n >= MAX_MESSAGES_PER_SIDE) {
          return [429, "You have sent the most messages a case can take"];
        }
      }
      await addEvent(client, id, req.user.id, "message", value.text, !side);
    });
  });

  app.post("/cases/:id/withdraw", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid case id");
    return inTransaction(req, res, "withdraw case failed", async (client) => {
      const kase = await lockCase(client, id);
      if (!kase || kase.opener_id !== req.user.id) return [404, "Case not found"];
      if (kase.status !== "open") return [409, "This case is closed"];
      await client.query(
        "UPDATE cases SET status = 'withdrawn', resolved_at = now() WHERE id = $1",
        [id]
      );
      await addEvent(client, id, req.user.id, "withdrawn", "");
    });
  });

  // Open cases, oldest first, or with ?status=closed the last ones closed.
  app.get("/admin/cases", authenticate, requireAdmin, async (req, res) => {
    const closed = req.query.status === "closed";
    try {
      const result = await pool.query(
        `${CASE_SELECT}
         WHERE admin_sees($1, k.opener_id, k.other_id)
           AND ${closed ? "k.status <> 'open' ORDER BY k.resolved_at DESC" : "k.status = 'open' ORDER BY k.created_at ASC"}, k.id ASC
         LIMIT 100`,
        [req.user.id]
      );
      res.json(result.rows.map((row) => toCase(row, "admin")));
    } catch (err) {
      return serverError(req, res, err, "list all cases failed");
    }
  });

  app.post("/admin/cases/:id/:decision", authenticate, requireAdmin, async (req, res) => {
    const id = parseId(req.params.id);
    const status = Object.hasOwn(DECISIONS, req.params.decision)
      ? DECISIONS[req.params.decision]
      : null;
    if (!id || !status) return fail(res, 400, "Invalid case id or decision");
    const { error, value } = validateCaseText(req.body);
    if (error) return fail(res, 400, error);
    return inTransaction(req, res, "decide case failed", async (client) => {
      const kase = await lockCase(client, id);
      if (!kase) return [404, "Case not found"];
      if (isSide(kase, req.user.id)) return [403, "Another admin has to decide your own case"];
      const found = await client.query("SELECT admin_sees($1, $2, $3) AS sees", [
        req.user.id,
        kase.opener_id,
        kase.other_id,
      ]);
      if (!found.rows[0].sees) return [404, "Case not found"];
      if (kase.status !== "open") return [409, "This case is closed"];
      await client.query(
        `UPDATE cases SET status = $2, decision_note = $3, resolved_at = now(), resolved_by = $4
         WHERE id = $1`,
        [id, status, value.text, req.user.id]
      );
      await addEvent(client, id, req.user.id, status, value.text, true);
    });
  });
}

module.exports = { registerCaseRoutes, CASE_WINDOW_DAYS };
