// Shared by the report and the case routes: the admin check and a transaction wrapper.
const pool = require("./db");

function createGuards({ fail, serverError }) {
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

  // Runs `work` in one transaction. It returns [status, error] to roll back, or { send, status }
  // to commit and answer with that body; nothing means 204. `duplicate` is the 409 text.
  const inTransaction = async (req, res, what, work, duplicate) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      const problem = Array.isArray(result);
      await client.query(problem ? "ROLLBACK" : "COMMIT");
      if (problem) return fail(res, result[0], result[1]);
      if (result) return res.status(result.status).json(result.send);
      return res.status(204).end();
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      if (err.code === "23505" && duplicate) return fail(res, 409, duplicate);
      return serverError(req, res, err, what);
    } finally {
      client.release();
    }
  };

  return { requireAdmin, inTransaction };
}

module.exports = { createGuards };
