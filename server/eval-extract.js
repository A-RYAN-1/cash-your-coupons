// Field accuracy of the rules baseline and of the model on the same cases.
// Text: node eval-extract.js            Screenshots: node eval-extract.js <folder with labels.json>
// labels.json: [{"file": "1.png", "expect": {"name": "", "value": 0, "code": "", "expiryDate": ""}}]
// Model rows need CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN. Only pictures of coupons that are
// already used or expired belong in the folder, and the folder is never committed.
const fs = require("fs");
const path = require("path");
const { createReader, parseRules, PROMPT_VERSION } = require("./extract");

const FIELDS = ["name", "value", "code", "expiryDate"];
const same = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

async function score(label, cases, read) {
  const right = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  let failed = 0;
  for (const [i, c] of cases.entries()) {
    const got = await read(c).catch(() => (failed++, null));
    for (const f of FIELDS) {
      if (got && same(got[f], c.expect[f])) right[f]++;
      else if (process.env.SHOW_MISSES)
        console.log(`  case ${i} ${f}: ${got?.[f]} wanted ${c.expect[f]}`);
    }
  }
  const total = FIELDS.reduce((sum, f) => sum + right[f], 0);
  const per = FIELDS.map((f) => `${f} ${right[f]}/${cases.length}`).join(", ");
  console.log(
    `${label}: ${total}/${cases.length * FIELDS.length} fields (${per}), failed ${failed}`
  );
}

async function main() {
  const folder = process.argv[2];
  const cases = folder
    ? JSON.parse(fs.readFileSync(path.join(folder, "labels.json"), "utf8")).map((c) => ({
        expect: c.expect,
        image: `data:image/${/\.jpe?g$/i.test(c.file) ? "jpeg" : "png"};base64,${fs
          .readFileSync(path.join(folder, c.file))
          .toString("base64")}`,
      }))
    : require("./data/extract_cases.json");
  console.log(`cases: ${cases.length}, prompt ${PROMPT_VERSION}`);
  if (!folder) await score("rules", cases, async (c) => parseRules(c.text));
  const models = (
    process.env.EXTRACT_MODELS ||
    "@cf/mistralai/mistral-small-3.1-24b-instruct,@cf/qwen/qwen3.8-27b"
  ).split(",");
  for (const model of models) {
    const read = createReader({
      accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
      token: process.env.CLOUDFLARE_AI_TOKEN,
      model,
    });
    if (!read) return console.log("no Cloudflare credentials, model rows skipped");
    await score(model, cases, ({ text, image }) => read({ text, image }));
  }
}

main();
