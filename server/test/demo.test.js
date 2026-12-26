// The public demo admin on a real Postgres: it works on demo accounts only.
const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { createApp } = require("../app");
const pool = require("../db");
const { seedDemo } = require("../seed");

const app = createApp({ authLimit: 1000, listingLimit: 1000, apiLimit: 1000 });
const suffix = Date.now().toString(36);
const emails = ["seller", "buyer"].map((n) => `demo-scope-${n}-${suffix}@example.com`);
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const get = (token, path) => request(app).get(path).set(auth(token));
const post = (token, path, body) => request(app).post(path).set(auth(token)).send(body);
const signIn = async (path, email, password) =>
  (await request(app).post(path).send({ email, password })).body.token;

test.after(async () => {
  const users = "(SELECT id FROM users WHERE email = ANY($1))";
  await pool.query(`DELETE FROM reports WHERE reporter_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM coupons WHERE seller_id IN ${users}`, [emails]);
  await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]);
  await pool.end();
});

test("the demo admin sees the samples, and nothing from other people", async () => {
  await seedDemo();
  await seedDemo();
  const admin = await signIn("/auth/login", "admin-demo@cashyourcoupons.app", "demo-pass-123");
  const [seller, buyer] = await Promise.all(
    emails.map((email) => signIn("/auth/register", email, "correct-horse-1"))
  );
  const coupon = await post(seller, "/coupons", {
    name: "Private coupon",
    value: 100,
    category: "Food",
    expiryDate: new Date(Date.now() + 86400000).toISOString(),
  }).expect(201);
  await post(buyer, `/coupons/${coupon.body.id}/report`, { reason: "fake" }).expect(204);

  const reports = (await get(admin, "/admin/reports").expect(200)).body;
  const sample = reports.filter((r) => r.coupon.name === "Cafe Nook 200 off");
  assert.equal(sample.length, 1);
  assert.ok(!reports.some((r) => r.coupon.id === coupon.body.id));
  const mine = await pool.query("SELECT id FROM reports WHERE coupon_id = $1", [coupon.body.id]);
  await post(admin, `/admin/reports/${mine.rows[0].id}/remove`).expect(404);

  const cases = (await get(admin, "/admin/cases").expect(200)).body;
  assert.equal(cases.filter((c) => c.coupon.name === "Gadget Hub 400 off").length, 1);
});
