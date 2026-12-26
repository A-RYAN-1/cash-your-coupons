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

-- A coupon given up in an accepted exchange is 'exchanged', one under review is 'reported', one an
-- admin took down is 'removed'. This replaces the original check.
ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_status_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_status_check
  CHECK (status IN ('listed', 'sold', 'withdrawn', 'exchanged', 'reported', 'removed'));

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

-- A token carries this number and is refused when it is behind; a password reset raises it.
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;

-- One rating per person per deal: each side of a purchase or an accepted swap may rate the other once.
CREATE TABLE IF NOT EXISTS ratings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID REFERENCES purchases(id),
  exchange_id UUID REFERENCES exchanges(id),
  rater_id    UUID NOT NULL REFERENCES users(id),
  rated_id    UUID NOT NULL REFERENCES users(id),
  stars       SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  note        TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(purchase_id, exchange_id) = 1),
  CHECK (rater_id <> rated_id),
  UNIQUE (purchase_id, rater_id),
  UNIQUE (exchange_id, rater_id)
);
CREATE INDEX IF NOT EXISTS ratings_rated_idx ON ratings (rated_id, created_at DESC);
CREATE INDEX IF NOT EXISTS purchases_seller_idx ON purchases (seller_id);

-- Reports of a listing and what an admin decided. One report per person per coupon, ever, so a
-- dismissed report cannot be filed again; the coupon is off the market while its report is open.
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'admin'));
CREATE TABLE IF NOT EXISTS reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id   UUID NOT NULL REFERENCES coupons(id),
  reporter_id UUID NOT NULL REFERENCES users(id),
  reason      TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'removed', 'dismissed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES users(id),
  UNIQUE (coupon_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS reports_open_idx ON reports (created_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS reports_reporter_idx ON reports (reporter_id, created_at);

-- A problem with a finished deal. One case per person per deal; the number is the ticket people
-- quote. Every line written on it, and how it ended, is kept in case_events.
CREATE TABLE IF NOT EXISTS cases (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number        INTEGER GENERATED ALWAYS AS IDENTITY (START WITH 1001),
  purchase_id   UUID REFERENCES purchases(id),
  exchange_id   UUID REFERENCES exchanges(id),
  coupon_id     UUID NOT NULL REFERENCES coupons(id),
  opener_id     UUID NOT NULL REFERENCES users(id),
  other_id      UUID NOT NULL REFERENCES users(id),
  reason        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open', 'upheld', 'rejected', 'withdrawn')),
  decision_note TEXT NOT NULL DEFAULT '' CHECK (char_length(decision_note) <= 500),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at   TIMESTAMPTZ,
  resolved_by   UUID REFERENCES users(id),
  CHECK (num_nonnulls(purchase_id, exchange_id) = 1),
  CHECK (opener_id <> other_id),
  UNIQUE (purchase_id, opener_id),
  UNIQUE (exchange_id, opener_id)
);
CREATE INDEX IF NOT EXISTS cases_opener_idx ON cases (opener_id, created_at);
CREATE INDEX IF NOT EXISTS cases_other_idx ON cases (other_id);
CREATE INDEX IF NOT EXISTS cases_open_idx ON cases (created_at) WHERE status = 'open';
CREATE TABLE IF NOT EXISTS case_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number     INTEGER GENERATED ALWAYS AS IDENTITY,
  case_id    UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  author_id  UUID NOT NULL REFERENCES users(id),
  from_admin BOOLEAN NOT NULL DEFAULT false,
  kind       TEXT NOT NULL
             CHECK (kind IN ('opened', 'message', 'upheld', 'rejected', 'withdrawn')),
  body       TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS case_events_case_idx ON case_events (case_id, number);

-- Who an admin may read and decide for. The demo admin's password is public, so it sees a report
-- or a case only when both people on it are demo accounts; any other admin sees all.
CREATE OR REPLACE FUNCTION admin_sees(viewer UUID, one UUID, two UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM users v
    WHERE v.id = viewer AND v.role = 'admin'
      AND (v.email <> 'admin-demo@cashyourcoupons.app'
        OR (SELECT count(*) FROM users WHERE id IN (one, two) AND email IN (
              'seller-demo@cashyourcoupons.app', 'buyer-demo@cashyourcoupons.app',
              'admin-demo@cashyourcoupons.app')) = 2)
  )
$$;
