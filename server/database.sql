-- Idempotent schema; applied by `npm run migrate` on every deploy.
CREATE TABLE IF NOT EXISTS users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email       TEXT NOT NULL UNIQUE,
  password    TEXT NOT NULL,
  name        TEXT NOT NULL DEFAULT '',
  gender      TEXT NOT NULL DEFAULT '',
  age         TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  dob         TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A listing stays in the table after it is sold or withdrawn, so history is kept.
CREATE TABLE IF NOT EXISTS coupons (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id   UUID NOT NULL REFERENCES users(id),
  name        TEXT NOT NULL,
  value       NUMERIC(10, 2) NOT NULL CHECK (value > 0),
  details     TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL,
  expiry_date TIMESTAMPTZ NOT NULL,
  status      TEXT NOT NULL DEFAULT 'listed' CHECK (status IN ('listed', 'sold', 'withdrawn')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coupons_listed_idx ON coupons (expiry_date) WHERE status = 'listed';
CREATE INDEX IF NOT EXISTS coupons_seller_idx ON coupons (seller_id);

-- A coupon given up in an accepted exchange is 'exchanged'; this replaces the original check.
ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_status_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_status_check
  CHECK (status IN ('listed', 'sold', 'withdrawn', 'exchanged'));

-- Optional voucher code. Never returned by browse or search; the buyer sees it only after a
-- purchase, and each side of an accepted exchange sees the code of the coupon they received.
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS voucher_code TEXT;
ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_voucher_code_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_voucher_code_check
  CHECK (voucher_code IS NULL OR char_length(voucher_code) BETWEEN 1 AND 100);

-- One row per sale; the unique coupon_id means a coupon can be bought only once.
CREATE TABLE IF NOT EXISTS purchases (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id    UUID NOT NULL UNIQUE REFERENCES coupons(id),
  buyer_id     UUID NOT NULL REFERENCES users(id),
  seller_id    UUID NOT NULL REFERENCES users(id),
  coupon_name  TEXT NOT NULL,
  coupon_value NUMERIC(10, 2) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id)
);
CREATE INDEX IF NOT EXISTS purchases_buyer_idx ON purchases (buyer_id);

-- An offer to swap the offerer coupon for the owner coupon. One pending offer per pair.
CREATE TABLE IF NOT EXISTS exchanges (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offered_coupon_id   UUID NOT NULL REFERENCES coupons(id),
  requested_coupon_id UUID NOT NULL REFERENCES coupons(id),
  offerer_id          UUID NOT NULL REFERENCES users(id),
  owner_id            UUID NOT NULL REFERENCES users(id),
  status              TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at         TIMESTAMPTZ,
  CHECK (offerer_id <> owner_id),
  CHECK (offered_coupon_id <> requested_coupon_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS exchanges_pending_pair_idx
  ON exchanges (offered_coupon_id, requested_coupon_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS exchanges_offerer_idx ON exchanges (offerer_id);
CREATE INDEX IF NOT EXISTS exchanges_owner_idx ON exchanges (owner_id);

-- What the seller did with the category suggestion: kept it or changed it. One row per listing,
-- written with the listing, so the rows are a labelled set grown from real use.
CREATE TABLE IF NOT EXISTS suggestion_feedback (
  coupon_id  UUID PRIMARY KEY REFERENCES coupons(id),
  seller_id  UUID NOT NULL REFERENCES users(id),
  suggested  TEXT NOT NULL,
  chosen     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Password recovery: a short code mailed to the account email. Only its hash is stored, it
-- expires, and it locks after a few wrong guesses.
CREATE TABLE IF NOT EXISTS password_resets (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  attempts   INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets (user_id, created_at);

-- Tokens issued before this moment are refused; a password reset moves it to now.
ALTER TABLE users ADD COLUMN IF NOT EXISTS sessions_valid_after TIMESTAMPTZ NOT NULL DEFAULT 'epoch';
