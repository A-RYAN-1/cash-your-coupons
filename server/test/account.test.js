// A person's copy of their data, and deleting the account, on a real Postgres.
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
const password = "correct-horse-1";
const auth = (user) => ({ Authorization: `Bearer ${user.token}` });

async function register(name) {
  const email = `account-${name}-${suffix}@example.com`;
  const res = await request(app).post("/auth/register").send({ email, password }).expect(201);
  return { email, token: res.body.token, id: res.body.user.id };
}

async function list(user, name) {
  const res = await request(app)
    .post("/coupons")
    .set(auth(user))
    .send({
      name,
      value: 100,
      category: "Food",
      details: "private words",
      voucherCode: "CODE-1",
      expiryDate: new Date(Date.now() + 5 * 86400000).toISOString(),
    })
    .expect(201);
  return res.body.id;
}

const erase = (user, body = { password }) => request(app).delete("/me").set(auth(user)).send(body);

test.after(() => pool.end());

test("export holds my data and no one else's identity", async () => {
  const seller = await register("x-seller");
  const buyer = await register("x-buyer");
  const id = await list(seller, "Pizza");
  await request(app).post(`/coupons/${id}/buy`).set(auth(buyer)).expect(201);
  const res = await request(app).get("/me/export").set(auth(buyer)).expect(200);
  assert.equal(res.body.profile.email, buyer.email);
  assert.equal(res.body.purchases[0].voucher_code, "CODE-1");
  assert.ok(!res.text.includes(seller.email) && !res.text.includes(seller.id));
  assert.ok(!res.text.includes("password"));
});

test("deleting erases the person, keeps the buyer's code and frees the email", async () => {
  const seller = await register("d-seller");
  const buyer = await register("d-buyer");
  const sold = await list(seller, "Sold");
  const open = await list(seller, "Open");
  await request(app).post(`/coupons/${sold}/buy`).set(auth(buyer)).expect(201);

  await erase(seller, { password: "wrong-password-1" }).expect(403);
  await erase(seller).expect(204);

  await request(app).get("/me").set(auth(seller)).expect(401);
  await request(app).post("/auth/login").send({ email: seller.email, password }).expect(401);
  const rows = await pool.query(
    "SELECT id, status, voucher_code, details FROM coupons WHERE seller_id = $1",
    [seller.id]
  );
  const byId = Object.fromEntries(rows.rows.map((row) => [row.id, row]));
  assert.equal(byId[open].status, "withdrawn");
  assert.equal(byId[open].voucher_code, null);
  assert.equal(byId[open].details, "");
  assert.match(byId[sold].voucher_code, /^enc1:/);
  await register("d-seller");
});

test("an open case blocks deletion for both people", async () => {
  const seller = await register("c-seller");
  const buyer = await register("c-buyer");
  const id = await list(seller, "Disputed");
  const purchase = await request(app).post(`/coupons/${id}/buy`).set(auth(buyer)).expect(201);
  await request(app)
    .post("/cases")
    .set(auth(buyer))
    .send({ purchaseId: purchase.body.id, reason: "invalid_code", note: "No such code" })
    .expect(201);
  await erase(seller).expect(409);
  await erase(buyer).expect(409);
});
