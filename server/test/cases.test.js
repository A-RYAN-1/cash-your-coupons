// Cases on a real Postgres: who may open one, who may read it, and how it ends.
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
const emails = ["seller", "buyer", "admin", "stranger"].map(
  (n) => `case-${n}-${suffix}@example.com`
);
const auth = (user) => ({ Authorization: `Bearer ${user.token}` });
const post = (user, path, body) => request(app).post(path).set(auth(user)).send(body);
const get = (user, path) => request(app).get(path).set(auth(user));

let seller;
let buyer;
let admin;
let stranger;

async function list(user, name) {
  const res = await post(user, "/coupons", {
    name,
    value: 100,
    category: "Food",
    expiryDate: new Date(Date.now() + 5 * 86400000).toISOString(),
  }).expect(201);
  return res.body.id;
}

async function sale(name) {
  const id = await list(seller, name);
  return (await post(buyer, `/coupons/${id}/buy`).expect(201)).body.id;
}

const problem = (deal) => ({ ...deal, reason: "invalid_code", note: "The shop says no such code" });
const open = async (deal) => (await post(buyer, "/cases", problem(deal)).expect(201)).body;

test.before(async () => {
  [seller, buyer, admin, stranger] = await Promise.all(
    emails.map(async (email) => {
      const body = { email, password: "correct-horse-1" };
      const res = await request(app).post("/auth/register").send(body).expect(201);
      return { token: res.body.token, id: res.body.user.id };
    })
  );
  await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [admin.id]);
});

test.beforeEach(() => pool.query("DELETE FROM cases WHERE opener_id = $1", [buyer.id]));

test.after(async () => {
  const users = "(SELECT id FROM users WHERE email = ANY($1))";
  await pool.query(`DELETE FROM cases WHERE opener_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM exchanges WHERE offerer_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM purchases WHERE buyer_id IN ${users}`, [emails]);
  await pool.query(`DELETE FROM coupons WHERE seller_id IN ${users}`, [emails]);
  await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]);
  await pool.end();
});

test("only the buyer opens a case on a sale, once, with a ticket number", async () => {
  const purchaseId = await sale("Bad code pizza");
  await post(seller, "/cases", problem({ purchaseId })).expect(404);
  await post(stranger, "/cases", problem({ purchaseId })).expect(404);
  await request(app).post("/cases").send(problem({ purchaseId })).expect(401);
  await post(buyer, "/cases", { purchaseId, reason: "bored", note: "x" }).expect(400);
  await post(buyer, "/cases", { purchaseId, reason: "used", note: "  " }).expect(400);

  const answers = await Promise.all(
    [1, 2, 3].map(() => post(buyer, "/cases", problem({ purchaseId })))
  );
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409, 409]);
  const made = answers.find((a) => a.status === 201).body;
  assert.match(made.ticket, /^CYC-\d{4,}$/);
  assert.equal(made.coupon.name, "Bad code pizza");
});

test("both sides and an admin read the thread, nobody else, and no one is named", async () => {
  const kase = await open({ purchaseId: await sale("Thread pizza") });
  await post(seller, `/cases/${kase.id}/messages`, { text: "It worked for me" }).expect(204);
  await post(admin, `/cases/${kase.id}/messages`, { text: "Send the shop's reply" }).expect(204);
  await post(stranger, `/cases/${kase.id}/messages`, { text: "hi" }).expect(404);
  await get(stranger, `/cases/${kase.id}`).expect(404);

  const lines = async (user) => {
    const res = await get(user, `/cases/${kase.id}`).expect(200);
    const text = JSON.stringify(res.body);
    for (const who of [buyer, seller, admin]) assert.ok(!text.includes(who.id));
    return res.body.events.map((e) => e.from);
  };
  assert.deepEqual(await lines(buyer), ["you", "other", "support"]);
  assert.deepEqual(await lines(seller), ["other", "you", "support"]);
  assert.deepEqual(await lines(admin), ["opener", "other", "support"]);
  const theirs = await get(seller, "/cases").expect(200);
  assert.equal(theirs.body.find((c) => c.id === kase.id).role, "other");
});

test("an admin decides once, with a note, and an upheld case counts as a strike", async () => {
  const kase = await open({ purchaseId: await sale("Upheld pizza") });
  const path = `/admin/cases/${kase.id}`;
  await get(buyer, "/admin/cases").expect(403);
  await post(seller, `${path}/reject`, { text: "no" }).expect(403);
  await post(admin, `${path}/constructor`, { text: "x" }).expect(400);
  await post(admin, `${path}/uphold`, {}).expect(400);

  const answers = await Promise.all(
    [1, 2, 3].map(() => post(admin, `${path}/uphold`, { text: "The code was already used" }))
  );
  assert.deepEqual(answers.map((a) => a.status).sort(), [204, 409, 409]);
  await post(buyer, `/cases/${kase.id}/messages`, { text: "thanks" }).expect(409);
  await post(buyer, `/cases/${kase.id}/withdraw`).expect(409);
  const seen = (await get(seller, `/cases/${kase.id}`).expect(200)).body;
  assert.equal(seen.status, "upheld");
  assert.equal(seen.decisionNote, "The code was already used");
  assert.equal(seen.strikes, undefined);
  const closed = (await get(admin, "/admin/cases?status=closed").expect(200)).body;
  assert.equal(closed.find((c) => c.id === kase.id).strikes, 1);
});

test("either side of a swap can open a case about the coupon they received", async () => {
  const wanted = await list(seller, "Seller coffee");
  const offered = await list(buyer, "Buyer burger");
  const body = { offeredCouponId: offered, requestedCouponId: wanted };
  const exchangeId = (await post(buyer, "/exchanges", body).expect(201)).body.id;
  await post(buyer, "/cases", problem({ exchangeId })).expect(404);
  await post(seller, `/exchanges/${exchangeId}/accept`).expect(200);

  assert.equal((await open({ exchangeId })).coupon.name, "Seller coffee");
  const theirs = (await post(seller, "/cases", problem({ exchangeId })).expect(201)).body;
  assert.equal(theirs.coupon.name, "Buyer burger");
  await post(seller, `/cases/${theirs.id}/withdraw`).expect(204);
  await post(seller, `/cases/${theirs.id}/withdraw`).expect(409);
  await pool.query("DELETE FROM cases WHERE opener_id = $1", [seller.id]);
});

test("a deal older than 30 days is too late, and only five cases a day", async () => {
  const old = await sale("Old pizza");
  await pool.query("UPDATE purchases SET created_at = now() - interval '31 days' WHERE id = $1", [
    old,
  ]);
  await post(buyer, "/cases", problem({ purchaseId: old })).expect(409);

  const deals = [];
  for (let n = 1; n <= 7; n += 1) deals.push(await sale(`Limit ${n}`));
  const answers = await Promise.all(
    deals.map((purchaseId) => post(buyer, "/cases", problem({ purchaseId })))
  );
  const count = (status) => answers.filter((a) => a.status === status).length;
  assert.deepEqual([count(201), count(429)], [5, 2]);
});

test("a side can send twenty messages on a case", async () => {
  const kase = await open({ purchaseId: await sale("Chatty pizza") });
  for (let n = 1; n <= 20; n += 1) {
    await post(buyer, `/cases/${kase.id}/messages`, { text: `line ${n}` }).expect(204);
  }
  await post(buyer, `/cases/${kase.id}/messages`, { text: "one more" }).expect(429);
  await post(seller, `/cases/${kase.id}/messages`, { text: "my first" }).expect(204);
});
