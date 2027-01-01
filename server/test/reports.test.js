// Reports on a real Postgres: a report hides the listing, an admin alone decides it.
const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

process.env.JWT_SECRET = process.env.JWT_SECRET || "t".repeat(40);
process.env.VOUCHER_KEY = process.env.VOUCHER_KEY || "0".repeat(64);
process.env.DATABASE_URL =
  process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5433/coupons";

const { createApp } = require("../app");
const pool = require("../db");

const app = createApp({ authLimit: 1000, listingLimit: 1000, apiLimit: 1000 });
const suffix = Date.now().toString(36);
const emails = ["seller", "buyer", "admin"].map((n) => `report-${n}-${suffix}@example.com`);
const auth = (user) => ({ Authorization: `Bearer ${user.token}` });

const post = (user, path, body) => request(app).post(path).set(auth(user)).send(body);
const get = (user, path) => request(app).get(path).set(auth(user));

async function list(user, name) {
  const res = await post(user, "/coupons", {
    name,
    value: 100,
    category: "Food",
    expiryDate: new Date(Date.now() + 5 * 86400000).toISOString(),
  }).expect(201);
  return res.body.id;
}

let seller;
let buyer;
let admin;

test.before(async () => {
  [seller, buyer, admin] = await Promise.all(
    emails.map(async (email) => {
      const body = { email, password: "correct-horse-1" };
      const res = await request(app).post("/auth/register").send(body).expect(201);
      return { token: res.body.token, id: res.body.user.id };
    })
  );
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [admin.id]);
});

test.beforeEach(() => pool.query("DELETE FROM reports WHERE reporter_id = $1", [buyer.id]));

test.after(async () => {
  const users = "(SELECT id FROM users WHERE email = ANY($1))";
  await pool.query(`DELETE FROM reports WHERE reporter_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM exchanges WHERE offerer_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM purchases WHERE buyer_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM coupons WHERE seller_id IN ${users}`, [emails]);
  await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]);
  await pool.end();
});

const inBrowse = async (id) => {
  const all = await get(buyer, "/coupons").expect(200);
  const search = await get(buyer, "/coupons?category=Food").expect(200);
  const seen = [all, search].map((res) => res.body.some((c) => c.id === id));
  assert.equal(seen[0], seen[1]);
  return seen[0];
};
const reportOf = async (id, query = "") => {
  const res = await get(admin, `/admin/reports${query}`).expect(200);
  return res.body.find((r) => r.coupon.id === id);
};

test("a report hides the listing and blocks buying, swapping and withdrawing it", async () => {
  const id = await list(seller, "Reported pizza");
  const mine = await list(buyer, "Swap for pizza");
  const offer = { offeredCouponId: mine, requestedCouponId: id };
  const swap = (await post(buyer, "/exchanges", offer).expect(201)).body.id;
  assert.equal(await inBrowse(id), true);

  await post(seller, `/coupons/${id}/report`, { reason: "fake" }).expect(403);
  await post(buyer, `/coupons/${id}/report`, { reason: "bored" }).expect(400);
  await request(app).post(`/coupons/${id}/report`).send({ reason: "fake" }).expect(401);
  await post(buyer, `/coupons/${id}/report`, { reason: "fake", note: " No such shop " }).expect(
    204
  );

  assert.equal(await inBrowse(id), false);
  await post(buyer, `/coupons/${id}/buy`).expect(404);
  await post(seller, `/exchanges/${swap}/accept`).expect(409);
  await request(app).delete(`/coupons/${id}`).set(auth(seller)).expect(409);
  const own = await get(seller, "/coupons/mine").expect(200);
  assert.equal(own.body.find((c) => c.id === id).underReview, true);

  const report = await reportOf(id);
  assert.equal(report.note, "No such shop");
  assert.ok(!JSON.stringify(report).includes(buyer.id));
});

test("only an admin sees and decides reports", async () => {
  const id = await list(seller, "Admin only");
  await post(buyer, `/coupons/${id}/report`, { reason: "used" }).expect(204);
  const report = await reportOf(id);
  for (const user of [seller, buyer]) {
    await get(user, "/admin/reports").expect(403);
    await post(user, `/admin/reports/${report.id}/remove`).expect(403);
  }
  await request(app).get("/admin/reports").expect(401);
  await post(admin, `/admin/reports/${report.id}/constructor`).expect(400);
  // The role cannot be taken through the profile.
  await request(app).put("/me").set(auth(buyer)).send({ role: "admin" }).expect(200);
  await get(buyer, "/admin/reports").expect(403);
});

test("removing takes the listing down for good and closes its offers", async () => {
  const id = await list(seller, "Remove me");
  const mine = await list(buyer, "Offer for removed");
  const offer = { offeredCouponId: mine, requestedCouponId: id };
  const swap = (await post(buyer, "/exchanges", offer).expect(201)).body.id;
  await post(buyer, `/coupons/${id}/report`, { reason: "offensive" }).expect(204);
  const { id: reportId } = await reportOf(id);

  // The same decision sent three times at once counts once.
  const answers = await Promise.all(
    [1, 2, 3].map(() => post(admin, `/admin/reports/${reportId}/remove`))
  );
  assert.deepEqual(answers.map((a) => a.status).sort(), [204, 409, 409]);
  assert.equal(await inBrowse(id), false);
  const swaps = await get(buyer, "/exchanges").expect(200);
  assert.equal(swaps.body.find((e) => e.id === swap).status, "cancelled");
  const closed = await reportOf(id, "?status=closed");
  assert.equal(closed.status, "removed");
  assert.equal(closed.sellerRemovals, 1);
});

test("dismissing puts the listing back and the same person cannot report it again", async () => {
  const id = await list(seller, "Honest pizza");
  await post(buyer, `/coupons/${id}/report`, { reason: "wrong" }).expect(204);
  const { id: reportId } = await reportOf(id);
  await post(admin, `/admin/reports/${reportId}/dismiss`).expect(204);
  assert.equal(await inBrowse(id), true);
  await post(buyer, `/coupons/${id}/report`, { reason: "wrong" }).expect(409);
  assert.equal(await inBrowse(id), true);
  await post(admin, `/admin/reports/${reportId}/remove`).expect(409);
});

test("five reports a day, also when they arrive together", async () => {
  const ids = await Promise.all([1, 2, 3, 4, 5, 6, 7].map((n) => list(seller, `Limit ${n}`)));
  const answers = await Promise.all(
    ids.map((id) => post(buyer, `/coupons/${id}/report`, { reason: "other" }))
  );
  const count = (status) => answers.filter((a) => a.status === status).length;
  assert.deepEqual([count(204), count(429)], [5, 2]);
});
