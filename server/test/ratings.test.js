// Ratings on a real Postgres: who may rate, once per deal, and the numbers others see.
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
const emails = ["seller", "buyer", "stranger"].map((n) => `rate-${n}-${suffix}@example.com`);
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

async function buy(from, to, name) {
  const res = await post(to, `/coupons/${await list(from, name)}/buy`).expect(201);
  return res.body.id;
}

let seller;
let buyer;
let stranger;

test.before(async () => {
  [seller, buyer, stranger] = await Promise.all(
    emails.map(async (email) => {
      const body = { email, password: "correct-horse-1" };
      const res = await request(app).post("/auth/register").send(body).expect(201);
      return { token: res.body.token, id: res.body.user.id };
    })
  );
});

test.after(async () => {
  const users = "(SELECT id FROM users WHERE email = ANY($1))";
  await pool.query(`DELETE FROM ratings WHERE rater_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM exchanges WHERE offerer_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM purchases WHERE buyer_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM coupons WHERE seller_id IN ${users}`, [emails]);
  await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]);
  await pool.end();
});

test("both sides of a purchase can rate once, and a stranger cannot", async () => {
  const purchaseId = await buy(seller, buyer, "Rated pizza");
  await post(stranger, "/ratings", { purchaseId, stars: 1 }).expect(404);
  const res = await post(buyer, "/ratings", { purchaseId, stars: 5, note: " Code worked " });
  assert.equal(res.status, 201);
  assert.equal(res.body.note, "Code worked");
  await post(buyer, "/ratings", { purchaseId, stars: 1 }).expect(409);
  await post(seller, "/ratings", { purchaseId, stars: 4 }).expect(201);

  const bought = await get(buyer, "/purchases").expect(200);
  assert.equal(bought.body.find((p) => p.id === purchaseId).myRating, 5);
  const sold = await get(seller, "/sales").expect(200);
  assert.equal(sold.body.find((s) => s.id === purchaseId).myRating, 4);
});

test("parallel ratings of one deal store exactly one", async () => {
  const purchaseId = await buy(seller, buyer, "Raced pizza");
  const answers = await Promise.all(
    [4, 4, 4, 4].map((stars) => post(buyer, "/ratings", { purchaseId, stars }))
  );
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409, 409, 409]);
});

test("a swap can be rated only after it is accepted", async () => {
  const requestedCouponId = await list(seller, "Swap wanted");
  const offeredCouponId = await list(buyer, "Swap given");
  const offer = await post(buyer, "/exchanges", { offeredCouponId, requestedCouponId }).expect(201);
  const exchangeId = offer.body.id;
  await post(buyer, "/ratings", { exchangeId, stars: 3 }).expect(404);
  await post(seller, `/exchanges/${exchangeId}/accept`).expect(200);
  await post(stranger, "/ratings", { exchangeId, stars: 3 }).expect(404);
  await post(buyer, "/ratings", { exchangeId, stars: 3 }).expect(201);
  const mine = (await get(buyer, "/exchanges").expect(200)).body.find((e) => e.id === exchangeId);
  const theirs = (await get(seller, "/exchanges").expect(200)).body.find(
    (e) => e.id === exchangeId
  );
  assert.equal(mine.myRating, 3);
  assert.equal(theirs.myRating, null);
});

test("listings show the seller's average and deals, and the notes never name the writer", async () => {
  const id = await list(seller, "Listed after ratings");
  const listing = (await get(stranger, "/coupons").expect(200)).body.find((c) => c.id === id);
  // Rated 5, 4 and 3 above; two sales and one swap.
  assert.deepEqual(listing.seller, { rating: 4, ratings: 3, deals: 3 });

  const res = await get(stranger, `/sellers/${seller.id}/ratings`).expect(200);
  assert.equal(res.body.rating, 4);
  assert.equal(res.body.recent.length, 1);
  assert.deepEqual(Object.keys(res.body.recent[0]).sort(), ["createdAt", "note", "stars"]);

  const fresh = await get(seller, `/sellers/${stranger.id}/ratings`).expect(200);
  assert.deepEqual(fresh.body, { rating: null, ratings: 0, deals: 0, recent: [] });
});

test("bad ratings are refused", async () => {
  const purchaseId = "00000000-0000-4000-8000-000000000000";
  for (const body of [
    {},
    { purchaseId },
    { purchaseId, stars: 0 },
    { purchaseId, stars: 6 },
    { purchaseId, stars: 4.5 },
    { purchaseId, stars: "5" },
    { purchaseId: "nope", stars: 5 },
    { purchaseId, exchangeId: purchaseId, stars: 5 },
    { purchaseId, stars: 5, note: "x".repeat(201) },
  ]) {
    await post(buyer, "/ratings", body).expect(400);
  }
  await post(buyer, "/ratings", { purchaseId, stars: 5 }).expect(404);
  await request(app).post("/ratings").send({ purchaseId, stars: 5 }).expect(401);
  await get(buyer, "/sellers/nope/ratings").expect(400);
  await get(buyer, `/sellers/${purchaseId}/ratings`).expect(404);
});
