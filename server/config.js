require("dotenv").config();

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name} (see server/.env.example)`);
  }
  return value;
}

const JWT_SECRET = required("JWT_SECRET");
if (JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters");
}

const VOUCHER_KEY = required("VOUCHER_KEY");
if (!/^[0-9a-fA-F]{64}$/.test(VOUCHER_KEY)) {
  throw new Error("VOUCHER_KEY must be 64 hex characters (openssl rand -hex 32)");
}

module.exports = {
  VOUCHER_KEY,
  DATABASE_URL: required("DATABASE_URL"),
  JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  PORT: Number(process.env.PORT) || 5000,
  // Comma-separated browser origins allowed to call the API.
  CORS_ORIGINS: (process.env.CORS_ORIGINS || "http://localhost:8081")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  DATABASE_SSL: process.env.DATABASE_SSL === "true",
  // Recovery mail (Brevo). Both unset: no mail is sent, the API still answers.
  BREVO_API_KEY: process.env.BREVO_API_KEY || "",
  MAIL_FROM: process.env.MAIL_FROM || "",

  // Reading screenshots (Cloudflare Workers AI). Unset: pasted text uses rules, pictures answer 503.
  CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || "",
  CLOUDFLARE_AI_TOKEN: process.env.CLOUDFLARE_AI_TOKEN || "",
  EXTRACT_MODEL: process.env.EXTRACT_MODEL || "@cf/mistralai/mistral-small-3.1-24b-instruct",
};
