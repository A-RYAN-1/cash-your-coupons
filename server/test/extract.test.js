const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const request = require("supertest");
const { registerExtractRoutes, createReader, parseRules, clean } = require("../extract");

const signedIn = (req, res, next) => ((req.user = { id: "u1" }), next());
const app = (options) => {
  const server = express();
  registerExtractRoutes(server, { authenticate: signedIn, ...options });
  return server;
};
const PNG = "data:image/png;base64,iVBORw0KGgo=";

test("rules read amount, code and date", () => {
  const got = parseRules("PizzaKart: Rs 200 off. Use code PZ200XQ7M. Valid till 31 Mar 2027.");
  assert.deepStrictEqual(got, {
    name: "PizzaKart",
    value: 200,
    code: "PZ200XQ7M",
    expiryDate: "2027-03-31",
  });
});

test("model output that a listing would refuse is dropped", () => {
  const got = clean({
    name: "a\nb",
    value: 999999,
    code: "x".repeat(101),
    expiryDate: "2027-02-30",
  });
  assert.deepStrictEqual(got, { name: null, value: null, code: null, expiryDate: null });
});

test("the model reply is parsed out of a fenced block", async () => {
  const reply = '```json\n{"name":"A","value":"1,500","code":"C1","expiryDate":"2027-04-30"}\n```';
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ result: { choices: [{ message: { content: reply } }] } }),
  });
  const read = createReader({ accountId: "a", token: "t", model: "m", fetchImpl });
  assert.strictEqual((await read({ text: "x" })).value, 1500);
});

test("without a model, text is read by rules and a picture is refused", async () => {
  const text = await request(app({ reader: null }))
    .post("/coupons/extract")
    .send({ text: "Rs 50 off, code SAVE50" });
  assert.strictEqual(text.body.source, "rules");
  assert.strictEqual(text.body.value, 50);
  const image = await request(app({ reader: null }))
    .post("/coupons/extract")
    .send({ image: PNG });
  assert.strictEqual(image.status, 503);
});

test("bad input is refused and a failing model does not lose pasted text", async () => {
  const reader = async () => {
    throw new Error("down");
  };
  const server = app({ reader });
  for (const body of [{}, { text: "a", image: PNG }, { image: "http://example.com/a.png" }]) {
    assert.strictEqual((await request(server).post("/coupons/extract").send(body)).status, 400);
  }
  assert.strictEqual(
    (await request(server).post("/coupons/extract").send({ text: "Rs 10" })).body.source,
    "rules"
  );
  assert.strictEqual(
    (await request(server).post("/coupons/extract").send({ image: PNG })).status,
    502
  );
});

test("a spent allowance is not reported as a retry", async () => {
  const fetchImpl = async () => ({ ok: false, status: 429 });
  const reader = createReader({ accountId: "a", token: "t", model: "m", fetchImpl });
  const res = await request(app({ reader })).post("/coupons/extract").send({ image: PNG });
  assert.strictEqual(res.status, 429);
  assert.match(res.body.error, /used up for today/);
});

test("a weak category guess is not filled in", async () => {
  const res = await request(app({ reader: null }))
    .post("/coupons/extract")
    .send({ text: "Swiggy: You won Rs 250 off. Use code SWGTEST250. Valid till 15 Mar 2027." });
  assert.strictEqual(res.body.name, "Swiggy");
  assert.strictEqual(res.body.category, null);
});

test("one person cannot use up the reads", async () => {
  const server = app({ reader: null, userLimit: 2 });
  for (const expected of [200, 200, 429]) {
    const res = await request(server).post("/coupons/extract").send({ text: "Rs 10" });
    assert.strictEqual(res.status, expected);
  }
});
