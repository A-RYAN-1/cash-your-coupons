// Ratings after a deal. Only the two sides of a purchase or an accepted swap can rate, once each,
// and the average is always computed from the rows, so it cannot drift from them.
const pool = require("./db");
const { parseId, validateRating } = require("./validation");

// What a user's record looks like to others. `id` is a trusted SQL expression, never user input.
const trustColumns = (id) => `
  (SELECT round(avg(stars), 1)::float8 FROM ratings WHERE rated_id = ${id}) AS rating,
  (SELECT count(*)::int FROM ratings WHERE rated_id = ${id}) AS ratings,
  ((SELECT count(*) FROM purchases WHERE seller_id = ${id}) +
   (SELECT count(*) FROM exchanges
    WHERE status = 'accepted' AND (offerer_id = ${id} OR owner_id = ${id})))::int AS deals`;

const toTrust = (row) => ({ rating: row.rating, ratings: row.ratings, deals: row.deals });

// The insert reads the deal it belongs to, so a stranger's or an unfinished deal inserts nothing.
const INSERT = {
  purchaseId: `
    INSERT INTO ratings (purchase_id, rater_id, rated_id, stars, note)
    SELECT id, $2::uuid, CASE WHEN buyer_id = $2::uuid THEN seller_id ELSE buyer_id END, $3, $4
    FROM purchases WHERE id = $1 AND $2::uuid IN (buyer_id, seller_id)
    RETURNING stars, note, created_at`,
  exchangeId: `
    INSERT INTO ratings (exchange_id, rater_id, rated_id, stars, note)
    SELECT id, $2::uuid, CASE WHEN offerer_id = $2::uuid THEN owner_id ELSE offerer_id END, $3, $4
    FROM exchanges
    WHERE id = $1 AND status = 'accepted' AND $2::uuid IN (offerer_id, owner_id)
    RETURNING stars, note, created_at`,
};

const toRating = (row) => ({ stars: row.stars, note: row.note, createdAt: row.created_at });

function registerRatingRoutes(app, { authenticate, fail, serverError }) {
  app.post("/ratings", authenticate, async (req, res) => {
    const { error, value } = validateRating(req.body);
    if (error) return fail(res, 400, error);
    try {
      const result = await pool.query(INSERT[value.deal], [
        value.dealId,
        req.user.id,
        value.stars,
        value.note,
      ]);
      if (result.rowCount === 0) return fail(res, 404, "Deal not found or not finished");
      res.status(201).json(toRating(result.rows[0]));
    } catch (err) {
      if (err.code === "23505") return fail(res, 409, "You already rated this deal");
      return serverError(req, res, err, "rate deal failed");
    }
  });

  // A seller's record and the latest ratings with a note. Who wrote them is not returned.
  app.get("/sellers/:id/ratings", authenticate, async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return fail(res, 400, "Invalid seller id");
    try {
      const [trust, recent] = await Promise.all([
        pool.query(`SELECT ${trustColumns("u.id")} FROM users u WHERE u.id = $1`, [id]),
        pool.query(
          `SELECT stars, note, created_at FROM ratings
           WHERE rated_id = $1 AND note <> '' ORDER BY created_at DESC, id ASC LIMIT 5`,
          [id]
        ),
      ]);
      if (trust.rows.length === 0) return fail(res, 404, "Seller not found");
      res.json({ ...toTrust(trust.rows[0]), recent: recent.rows.map(toRating) });
    } catch (err) {
      return serverError(req, res, err, "load seller ratings failed");
    }
  });
}

module.exports = { registerRatingRoutes, trustColumns, toTrust };
