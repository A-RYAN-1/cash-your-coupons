const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const pool = require("./db");
const {
  JWT_SECRET,
  JWT_EXPIRES_IN,
  CORS_ORIGINS,
  BREVO_API_KEY,
  MAIL_FROM,
  CLOUDFLARE_ACCOUNT_ID,
  CLOUDFLARE_AI_TOKEN,
  EXTRACT_MODEL,
} = require("./config");
const {
  CATEGORIES,
  validateCredentials,
  validateCoupon,
  validateProfile,
  parseId,
} = require("./validation");
const logger = require("./logger");
const vault = require("./vault");
const { suggest } = require("./suggest");
const { registerExchangeRoutes, cancelOffersOn } = require("./exchanges");
const { registerRatingRoutes, trustColumns, toTrust } = require("./ratings");
const { registerReportRoutes } = require("./reports");
const { registerCaseRoutes } = require("./cases");
const { registerAccountRoutes } = require("./account");
const { registerRecoveryRoutes } = require("./recovery");
const { createMailer } = require("./mailer");
const { registerExtractRoutes, createReader } = require("./extract");

// The code itself is never selected for a listing other people can see, only whether one exists.
const COUPON_COLUMNS =
  "id, seller_id, name, value, details, category, expiry_date, created_at, (voucher_code IS NOT NULL) AS has_code";
const PROFILE_COLUMNS = "id, email, name, gender, age, phone, address, dob, role";

// The shape the app already used for a listing, minus the seller's email.
const toCoupon = (row) => ({
  id: row.id,
  sellerId: row.seller_id,
  name: row.name,
  value: row.value,
  details: row.details,
  category: row.category,
  expiryDate: row.expiry_date,
  createdAt: row.created_at,
  hasCode: row.has_code,
});

const toPurchase = (row) => ({
  id: row.id,
  couponId: row.coupon_id,
  couponName: row.coupon_name,
  couponValue: row.coupon_value,
  voucherCode: vault.open(row.voucher_code),
  createdAt: row.created_at,
  myRating: row.my_stars ?? null,
});

function createApp({
  authLimit = 20,
  apiLimit = 300,
  listingLimit = 30,
  mailer = createMailer({ apiKey: BREVO_API_KEY, senderEmail: MAIL_FROM }),
  reader = createReader({
    accountId: CLOUDFLARE_ACCOUNT_ID,
    token: CLOUDFLARE_AI_TOKEN,
    model: EXTRACT_MODEL,
  }),
  extractLimit = 10,
} = {}) {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: CORS_ORIGINS }));
  // Screenshots are larger, so that route parses its own body after the sign-in check.
  const json = express.json({ limit: "50kb" });
  app.use((req, res, next) => (req.path === "/coupons/extract" ? next() : json(req, res, next)));

  // Request id on every request and one log line per response.
  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.setHeader("X-Request-Id", req.id);
    const start = Date.now();
    res.on("finish", () => {
      if (req.path === "/health") return;
      logger.info("request", {
        id: req.id,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Date.now() - start,
      });
    });
    next();
  });

  // A generous ceiling per client for every route; login and register get the stricter one below.
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: apiLimit,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests, slow down" },
    })
  );

  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: authLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts, try again in a few minutes" },
  });

  // Listing and the suggestion review cost a write or a scan, so they get a tighter ceiling.
  const listingRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: listingLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many listings, try again in a few minutes" },
  });

  const fail = (res, status, error) => res.status(status).json({ error });

  const serverError = (req, res, err, what) => {
    logger.error(what, { id: req.id, message: err.message, code: err.code });
    return fail(res, 500, "Server error");
  };

  // The phone app sends the token as a Bearer header; the web build holds it in an httpOnly cookie.
  const SESSION_COOKIE = "cyc-session";
  const tokenOf = (req) => {
    const header = req.headers.authorization;
    if (header) return header.replace(/^Bearer\s+/i, "");
    return /(?:^|;\s*)cyc-session=([^;]+)/.exec(req.headers.cookie || "")?.[1];
  };

  // A token is also refused when its session version is behind the account's (a reset raises it).
  const authenticate = (req, res, next) => {
    const token = tokenOf(req);
    if (!token) return fail(res, 401, "Access denied");
    jwt.verify(token, JWT_SECRET, async (err, payload) => {
      if (err) return fail(res, 401, "Invalid or expired token");
      try {
        const live = await pool.query(
          "SELECT 1 FROM users WHERE id = $1 AND session_version = $2",
          [payload.id, payload.v ?? 0]
        );
        if (live.rows.length === 0) return fail(res, 401, "Invalid or expired token");
      } catch (dbErr) {
        return serverError(req, res, dbErr, "session check failed");
      }
      req.user = { id: payload.id };
      next();
    });
  };

  const issueToken = (userId, version = 0) =>
    jwt.sign({ id: userId, v: version }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

  // Signs in: the token goes to the body (phone app) and into an httpOnly cookie (web build).
  // SameSite=Strict keeps other sites from riding the cookie, so no CSRF token is needed.
  const startSession = (req, res, userId, version) => {
    const token = issueToken(userId, version);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "strict",
      secure: req.secure,
      maxAge: jwt.decode(token).exp * 1000 - Date.now(),
    });
    return token;
  };

  app.post("/auth/logout", (req, res) => {
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "strict", secure: req.secure });
    res.status(204).end();
  });

  app.get("/health", async (req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch (err) {
      logger.error("health check failed", { message: err.message });
      res.status(503).json({ status: "database unavailable" });
    }
  });

  app.get("/categories", (req, res) => res.json(CATEGORIES));

  app.post("/auth/register", authRateLimit, async (req, res) => {
    const { error, email, password } = validateCredentials(req.body);
    if (error) return fail(res, 400, error);
    try {
      const hashed = await bcrypt.hash(password, 10);
      const result = await pool.query(
        `INSERT INTO users (email, password) VALUES ($1, $2) RETURNING ${PROFILE_COLUMNS}`,
        [email, hashed]
      );
      const user = result.rows[0];
      res.status(201).json({ token: startSession(req, res, user.id), user });
    } catch (err) {
      if (err.code === "23505") return fail(res, 409, "An account with this email already exists");
      return serverError(req, res, err, "register failed");
    }
  });

  app.post("/auth/login", authRateLimit, async (req, res) => {
    const { error, email, password } = validateCredentials(req.body, { strictPassword: false });
    if (error) return fail(res, 400, error);
    try {
      const result = await pool.query(
        `SELECT password, session_version, ${PROFILE_COLUMNS} FROM users WHERE email = $1`,
        [email]
      );
      const { password: hash, session_version: version, ...user } = result.rows[0] || {};
      if (!hash || !(await bcrypt.compare(password, hash))) {
        return fail(res, 401, "Invalid email or password");
      }
      res.json({ token: startSession(req, res, user.id, version), user });
    } catch (err) {
      return serverError(req, res, err, "login failed");
    }
  });

  app.get("/me", authenticate, async (req, res) => {
    try {
      const result = await pool.query(`SELECT ${PROFILE_COLUMNS} FROM users WHERE id = $1`, [
        req.user.id,
      ]);
      if (result.rows.length === 0) return fail(res, 401, "Invalid or expired token");
      res.json(result.rows[0]);
    } catch (err) {
      return serverError(req, res, err, "load profile failed");
    }
  });

  app.put("/me", authenticate, async (req, res) => {
    const { error, value } = validateProfile(req.body);
    if (error) return fail(res, 400, error);
    try {
      const result = await pool.query(
        `UPDATE users SET name = $2, gender = $3, age = $4, phone = $5, address = $6, dob = $7
         WHERE id = $1 RETURNING ${PROFILE_COLUMNS}`,
        [req.user.id, value.name, value.gender, value.age, value.phone, value.address, value.dob]
      );
      if (result.rows.length === 0) return fail(res, 401, "Invalid or expired token");
      res.json(result.rows[0]);
    } catch (err) {
      return serverError(req, res, err, "save profile failed");
    }
  });

  // Other people's open, unexpired listings, soonest expiry first. With category and/or value
  // given, a listing matches when it has that category OR that value (the Exchange search).
  app.get("/coupons", authenticate, async (req, res) => {
    const { category, value } = req.query;
    const filters = [];
    const params = [req.user.id];
    if (category !== undefined) {
      if (typeof category !== "string") return fail(res, 400, "Invalid category");
      params.push(category.trim());
      filters.push(`lower(category) = lower($${params.length})`);
    }
    if (value !== undefined) {
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0) return fail(res, 400, "Invalid value");
      params.push(number);
      filters.push(`value = $${params.length}`);
    }
    const match = filters.length > 0 ? `AND (${filters.join(" OR ")})` : "";
    try {
      const result = await pool.query(
        `WITH page AS (
           SELECT ${COUPON_COLUMNS} FROM coupons
           WHERE status = 'listed' AND seller_id <> $1 AND expiry_date > now() ${match}
           ORDER BY expiry_date ASC, id ASC LIMIT 200
         ), trust AS (
           SELECT s.seller_id, ${trustColumns("s.seller_id")}
           FROM (SELECT DISTINCT seller_id FROM page) s
         )
         SELECT page.*, trust.rating, trust.ratings, trust.deals
         FROM page JOIN trust USING (seller_id)
         ORDER BY page.expiry_date ASC, page.id ASC`,
        params
      );
      res.json(result.rows.map((row) => ({ ...toCoupon(row), seller: toTrust(row) })));
    } catch (err) {
      return serverError(req, res, err, "list coupons failed");
    }
  });

  registerExtractRoutes(app, { authenticate, reader, userLimit: extractLimit });

  app.get("/coupons/mine", authenticate, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT ${COUPON_COLUMNS}, voucher_code, status FROM coupons
         WHERE seller_id = $1 AND status IN ('listed', 'reported') ORDER BY created_at DESC, id ASC`,
        [req.user.id]
      );
      // The seller may see the code they entered.
      res.json(
        result.rows.map((row) => ({
          ...toCoupon(row),
          voucherCode: vault.open(row.voucher_code),
          underReview: row.status === "reported",
        }))
      );
    } catch (err) {
      return serverError(req, res, err, "list own coupons failed");
    }
  });

  app.post("/coupons", authenticate, listingRateLimit, async (req, res) => {
    const { error, value } = validateCoupon(req.body);
    if (error) return fail(res, 400, error);
    // Optional: the category the app suggested, so the listing records kept or changed.
    const suggested = req.body.suggestedCategory;
    if (suggested !== undefined && !CATEGORIES.includes(suggested)) {
      return fail(res, 400, "Suggested category is not a known category");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `INSERT INTO coupons (seller_id, name, value, details, category, expiry_date, voucher_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COUPON_COLUMNS}`,
        [
          req.user.id,
          value.name,
          value.value,
          value.details,
          value.category,
          value.expiryDate,
          vault.seal(value.voucherCode),
        ]
      );
      if (suggested) {
        await client.query(
          `INSERT INTO suggestion_feedback (coupon_id, seller_id, suggested, chosen)
           VALUES ($1, $2, $3, $4)`,
          [result.rows[0].id, req.user.id, suggested, value.category]
        );
      }
      await client.query("COMMIT");
      res.status(201).json(toCoupon(result.rows[0]));
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      return serverError(req, res, err, "create coupon failed");
    } finally {
      client.release();
    }
  });

  // Review of the suggestion on real listings: how often sellers kept it, and the changes.
  // Only categories and listing names are returned, never who the seller is.
  app.get("/coupons/suggestions/summary", authenticate, listingRateLimit, async (req, res) => {
    try {
      const totals = await pool.query(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE suggested = chosen)::int AS kept
         FROM suggestion_feedback`
      );
      const changed = await pool.query(
        `SELECT c.name, f.suggested, f.chosen, f.created_at
         FROM suggestion_feedback f JOIN coupons c ON c.id = f.coupon_id
         WHERE f.suggested <> f.chosen ORDER BY f.created_at DESC LIMIT 50`
      );
      const { total, kept } = totals.rows[0];
      res.json({
        total,
        kept,
        changed: total - kept,
        keptRate: total === 0 ? null : kept / total,
        recentChanges: changed.rows.map((row) => ({
          name: row.name,
          suggested: row.suggested,
          chosen: row.chosen,
          createdAt: row.created_at,
        })),
      });
    } catch (err) {
      return serverError(req, res, err, "suggestion summary failed");
    }
  });

  // A category suggestion from the name and details; the seller confirms it in the app.
  app.post("/coupons/suggest", authenticate, (req, res) => {
    const { name, details = "" } = req.body || {};
    if (typeof name !== "string" || name.trim().length === 0 || name.length > 100) {
      return fail(res, 400, "Name is required and must be at most 100 characters");
    }
    if (typeof details !== "string" || details.length > 500) {
      return fail(res, 400, "Details must be at most 500 characters");
    }
    res.json(suggest(name, details));
  });

  // Withdraw: the seller takes a listing off sale. It stays in the table as 'withdrawn'.
  app.delete("/coupons/:id", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid coupon id");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `UPDATE coupons SET status = 'withdrawn'
         WHERE id = $1 AND seller_id = $2 AND status = 'listed'`,
        [id, req.user.id]
      );
      if (result.rowCount === 0) {
        const held = await client.query(
          "SELECT 1 FROM coupons WHERE id = $1 AND seller_id = $2 AND status = 'reported'",
          [id, req.user.id]
        );
        await client.query("ROLLBACK");
        if (held.rowCount > 0) return fail(res, 409, "This listing is under review");
        return fail(res, 404, "Listing not found or already sold");
      }
      await cancelOffersOn(client, [id]);
      await client.query("COMMIT");
      res.status(204).end();
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      return serverError(req, res, err, "withdraw coupon failed");
    } finally {
      client.release();
    }
  });

  // Buy: lock the row, check it, mark it sold and record the purchase in one transaction,
  // so two buyers cannot both get the same coupon.
  app.post("/coupons/:id/buy", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid coupon id");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const found = await client.query(
        "SELECT seller_id, name, value, status, expiry_date, voucher_code FROM coupons WHERE id = $1 FOR UPDATE",
        [id]
      );
      const coupon = found.rows[0];
      let problem = null;
      if (!coupon || coupon.status !== "listed") problem = [404, "Coupon is no longer available"];
      else if (coupon.seller_id === req.user.id) problem = [403, "You cannot buy your own coupon"];
      else if (new Date(coupon.expiry_date) <= new Date())
        problem = [409, "This coupon has expired"];
      if (problem) {
        await client.query("ROLLBACK");
        return fail(res, problem[0], problem[1]);
      }
      await client.query("UPDATE coupons SET status = 'sold' WHERE id = $1", [id]);
      await cancelOffersOn(client, [id]);
      const purchase = await client.query(
        `INSERT INTO purchases (coupon_id, buyer_id, seller_id, coupon_name, coupon_value)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, coupon_id, coupon_name, coupon_value, created_at`,
        [id, req.user.id, coupon.seller_id, coupon.name, coupon.value]
      );
      await client.query("COMMIT");
      // The buyer sees the code only now, in the response to their own purchase.
      res.status(201).json(toPurchase({ ...purchase.rows[0], voucher_code: coupon.voucher_code }));
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      return serverError(req, res, err, "buy coupon failed");
    } finally {
      client.release();
    }
  });

  app.get("/purchases", authenticate, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT p.id, p.coupon_id, p.coupon_name, p.coupon_value, p.created_at, c.voucher_code,
                r.stars AS my_stars
         FROM purchases p JOIN coupons c ON c.id = p.coupon_id
         LEFT JOIN ratings r ON r.purchase_id = p.id AND r.rater_id = $1
         WHERE p.buyer_id = $1 ORDER BY p.created_at DESC, p.id ASC`,
        [req.user.id]
      );
      res.json(result.rows.map(toPurchase));
    } catch (err) {
      return serverError(req, res, err, "list purchases failed");
    }
  });

  // What the signed-in user has sold: one row per sale. The buyer is never named and the code
  // is not returned, only what the seller listed and when it sold.
  app.get("/sales", authenticate, async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT p.id, p.coupon_id, p.coupon_name, p.coupon_value, p.created_at, r.stars AS my_stars
         FROM purchases p LEFT JOIN ratings r ON r.purchase_id = p.id AND r.rater_id = $1
         WHERE p.seller_id = $1 ORDER BY p.created_at DESC, p.id ASC`,
        [req.user.id]
      );
      res.json(
        result.rows.map((row) => ({
          id: row.id,
          couponId: row.coupon_id,
          couponName: row.coupon_name,
          couponValue: row.coupon_value,
          soldAt: row.created_at,
          myRating: row.my_stars,
        }))
      );
    } catch (err) {
      return serverError(req, res, err, "list sales failed");
    }
  });

  registerExchangeRoutes(app, { authenticate, fail, serverError });
  registerRatingRoutes(app, { authenticate, fail, serverError });
  registerReportRoutes(app, { authenticate, fail, serverError });
  registerCaseRoutes(app, { authenticate, fail, serverError });
  registerAccountRoutes(app, { authenticate, fail, serverError });
  registerRecoveryRoutes(app, { mailer, authRateLimit, fail, serverError });

  app.use((req, res) => fail(res, 404, "Not found"));

  // Malformed JSON and oversized bodies end up here; never leak a stack trace.
  app.use((err, req, res, _next) => {
    if (err.type === "entity.parse.failed") return fail(res, 400, "Invalid JSON");
    if (err.type === "entity.too.large") return fail(res, 413, "Request body too large");
    return serverError(req, res, err, "unhandled error");
  });

  return app;
}

module.exports = { createApp };
