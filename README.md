<h1 align="center">Cash Your Coupons</h1>

<p align="center">
  A mobile marketplace to sell, buy and find exchange matches for unused coupons.<br>
  List a coupon with its value and expiry, and other signed-in users can buy it before it expires.
</p>

<p align="center">
  <a href="https://cash-your-coupons.vercel.app"><strong>Live demo</strong></a>
  &middot;
  <a href="#try-it-live">Demo login</a>
  &middot;
  <a href="#how-it-works">How it works</a>
  &middot;
  <a href="#run-it-locally">Run locally</a>
  &middot;
  <a href="#environment-variables">Settings</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Expo-58-000020?logo=expo&logoColor=white" alt="Expo 58">
  <img src="https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black" alt="React Native 0.88">
  <img src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" alt="Express 4">
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL on Neon">
  <img src="https://img.shields.io/badge/Node-22-5FA04E?logo=nodedotjs&logoColor=white" alt="Node 22">
  <img src="https://img.shields.io/badge/Vercel-web-000000?logo=vercel&logoColor=white" alt="Web on Vercel">
  <img src="https://img.shields.io/badge/Render-API-46E3B7?logo=render&logoColor=black" alt="API on Render">
</p>

<p align="center">
  <a href="https://cash-your-coupons.vercel.app">
    <img src="docs/images/buy.png" width="90%" alt="The Buy screen on a desktop: a sidebar with Buy, Sell, Exchange, Orders and Account, a search field, category tiles and rails of coupons expiring soon and of the biggest value">
  </a>
</p>

<p align="center"><sub>Last updated: 2027-01-02 &middot; Live on free tiers (Vercel for the web build, Render for the API, Neon for Postgres); also runs in Expo Go</sub></p>

---

## Contents

- [About](#about)
- [Try it live](#try-it-live)
- [Features](#features)
- [Why it exists](#why-it-exists)
- [How it works](#how-it-works)
- [Engineering quality](#engineering-quality)
- [Run it locally](#run-it-locally)
- [Environment variables](#environment-variables)
- [Deployment](#deployment)
- [Status and roadmap](#status-and-roadmap)
- [Credits](#credits)

## About

Gift cards, promo codes and vouchers often expire unused because the person who got them has no
use for them. Cash Your Coupons lets that person list the coupon with a price and an expiry date,
and lets someone else buy it, so the value is used instead of lost.

Accounts, listings and purchase records live in PostgreSQL behind an Express API (`server/`); the app
is a React Native client built with Expo that talks to it through one small module (`api.js`).

## Try it live

Open **https://cash-your-coupons.vercel.app** and sign in with a public demo account:

| Who | Email | Password |
|---|---|---|
| Buyer | `buyer-demo@cashyourcoupons.app` | `demo-pass-123` |
| Seller | `seller-demo@cashyourcoupons.app` | `demo-pass-123` |
| Admin | `admin-demo@cashyourcoupons.app` | `demo-pass-123` |

The demo admin reads and decides reports and problem cases between the demo accounts only; what other
people write is never shown to it. One sample report and one sample case are put back each time the API starts.

It is a shared demo: anyone can sign in, and a purchase removes that coupon for everyone until the
API next starts and tops up the demo data. The first request after the API has been idle can take about a minute, because the free Render plan sleeps. Things to try
in the first two minutes:

1. On **Buy**, see the demo seller's coupons in rails (expiring soon, biggest value, just listed) with the full list below, and use the search box and the filter.
2. Press **Buy** on one: the purchase is recorded and the coupon leaves the list. A listing tagged "Voucher code included" hides its code until you buy it.
3. Open **Orders**, then **Bought**: the coupon you bought and, if the seller added one, its voucher code.
4. Open **Sell** and step through the form (name and category, then price and expiry as DD-MM-YYYY, then details, an optional voucher code that buyers see only after paying, and a preview card). Stop before List coupon if you do not want to add a row for everyone.
5. Open **Exchange**, enter a category such as Food or a price, and search other users' coupons. Press **Offer a swap** on a match: a sheet lists your own coupons with how their value compares; pick one.
6. In **Orders**, press **Rate seller** on a purchase to see the rating sheet. A sent rating cannot be changed.
7. Sign in as the other demo account, open **Orders**, then **Offers**, and accept or decline the swap.
8. Sign in as the admin, open **Account**, then Reported coupons (Keep or Remove) and Problems with deals (decide the case with a note).

<table>
  <tr>
    <td width="50%"><img src="docs/images/detail.png" alt="Coupon page on a desktop: the coupon on the left, the price with Buy now, the terms and the seller's rating on the right, more coupons in the same category below"><p align="center"><sub>Coupon page: price, Buy, terms and the seller's ratings sit beside the coupon; a tag shows a voucher code is included, never the code (<a href="#how-it-works">how a purchase works</a>)</sub></p></td>
    <td width="50%"><img src="docs/images/sell.png" alt="Sell, step 3 of 3 (Review): details, an optional voucher code and a preview card showing how buyers will see the Swiggy coupon"><p align="center"><sub>Sell, step 3: a three-step form (Coupon, Price, Review) ends with a preview of the card buyers will see; an optional voucher code is shown to buyers only after they pay (<a href="#features">features</a>)</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/exchange.png" alt="Exchange: three matches for a price of 300 and the Offer a swap sheet showing the coupon you get and your own coupon as a card with a value-gap pill"><p align="center"><sub>Exchange: the swap sheet shows the coupon you get on top and your coupons below, each with how much less or more it is worth (<a href="#features">features</a>)</sub></p></td>
    <td width="50%"><img src="docs/images/orders.png" alt="Orders, Bought tab: purchases as history cards with a Paid status, some with a voucher code, one already rated and the others with a Rate seller button"><p align="center"><sub>Orders, Bought: the voucher code is revealed after purchase (<a href="#features">features</a>)</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/offers.png" alt="Orders, Offers tab: a declined and a swapped offer as history cards"><p align="center"><sub>Offers: the owner accepts or declines a swap (<a href="#features">features</a>)</sub></p></td>
    <td width="50%"><img src="docs/images/account.png" alt="Account: a profile header, grouped rows for name, gender, age, phone, address and date of birth, shortcuts to Orders and Sell, links to help, terms and privacy, and rows to download your data or delete the account"><p align="center"><sub>Account: details as grouped rows (a tap opens the edit sheet), shortcuts, the help, terms and privacy links, your data, and Sign out (<a href="#features">features</a>)</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/reset.png" alt="Reset your password: email, the code from the email and a new password"><p align="center"><sub>Reset: a forgotten password is changed with a code mailed to the account (<a href="#features">features</a>)</sub></p></td>
    <td width="50%" align="center"><img src="docs/images/buy-phone.png" width="50%" alt="The Buy screen at phone width, with the five tabs in a bar at the bottom"><p align="center"><sub>The same Buy screen at phone width: the sidebar becomes a bottom bar</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/ratings.png" alt="Coupon list: every card shows the seller's average rating, the number of ratings and the number of finished deals"><p align="center"><sub>Listings show the seller's average, the ratings behind it and the finished deals (<a href="#features">features</a>)</sub></p></td>
    <td width="50%"><img src="docs/images/rate.png" alt="Rate the seller sheet with four of five stars chosen, an optional note and Send rating"><p align="center"><sub>Rating a deal: stars and an optional note, once per deal (<a href="#features">features</a>)</sub></p></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/images/report.png" width="50%" alt="Report this coupon sheet on a phone: five reasons, each with a line that explains it, an optional note and Send report"><p align="center"><sub>Reporting a listing: a reason and an optional note; the seller is not told who reported (<a href="#features">features</a>)</sub></p></td>
    <td width="50%"><img src="docs/images/reports-queue.png" alt="Reported coupons, the admin's list: two reports with the coupon, the reason, the note and Remove and Keep buttons"><p align="center"><sub>The admin's list, with sample reports from a test run: Keep or Remove (<a href="#features">features</a>)</sub></p></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/images/problem.png" width="50%" alt="Report a problem sheet on a phone: five reasons, each with a line that explains it, a box for what happened and Send"><p align="center"><sub>A problem with a deal: pick what is wrong and say what happened (<a href="#features">features</a>)</sub></p></td>
    <td width="50%" align="center"><img src="docs/images/case.png" width="50%" alt="Case CYC-1001 on a phone: the coupon, the reason, an Open label, two messages, a message box, Send and Withdraw the case"><p align="center"><sub>The case: both sides write on it and neither is named (<a href="#features">features</a>)</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/sell-import.png" alt="Sell, step 1: a pasted message has filled the form, with the brand, value, code and expiry that were read listed under the two buttons"><p align="center"><sub>Sell can start from a screenshot or a pasted message; here the text was read on the live site (<a href="#features">features</a>)</sub></p></td>
    <td width="50%"></td>
  </tr>
</table>

<p align="center"><sub>Screenshots are of the live site on 2026-12-23 and 2026-12-24, signed in with the demo buyer account, at 1440 px wide (the phone picture at 390 px). The report sheet is the live site on 2026-12-25 (nothing was sent); the admin's list and the two case pictures are from CI runs against a seeded database (2026-12-25 and 2026-12-26).</sub></p>

## Features

- **Phone and desktop layouts**: from 768 px wide the tabs become a sidebar and the full coupon list a grid of up to three columns, and the coupon page puts price, Buy and terms beside the coupon. Forms and history stay in a 640 px column. Phones keep the bottom bar.
- **Email and password accounts**: sign up and sign in; passwords are hashed with bcrypt and the login is a signed token: the phone app keeps it in AsyncStorage, the web build holds it in an httpOnly, Secure, SameSite=Strict cookie that scripts cannot read, so a reload stays signed in. A password reset ends every login issued before it. **Forgot your password** mails an 8-character code (30 minutes, one use, locked after 5 wrong guesses, 3 mails an hour per account) that sets a new password.
- **Sell**: list a coupon in three steps (Coupon, Price, Review) with a brand tile that updates as you type and, on the last step, a preview of the card buyers will see.
  - Categories are chips: Food, Clothes, Travel and others. "Suggest category" fills the chip from the name and details (a naive Bayes classifier in the API); the seller can change it, and nothing is saved until the coupon is listed. When the coupon is listed the API records whether the seller kept the suggestion or changed it, and `GET /coupons/suggestions/summary` shows the kept rate and the recent changes (names and categories only, never the seller).
  - Expiry is typed as DD-MM-YYYY, with one-tap shortcuts for 1 week, 1 month and 3 months.
  - An optional voucher code (up to 100 characters), stored encrypted (AES-256-GCM). Listings show only a "Voucher code included" tag; the code itself is never sent by browse or search.
- **Fill the Sell form from a screenshot or a message**: pick a picture or paste the text; what is read fills the form and the seller checks it before listing. The face value goes into Details; the seller still sets the price. Pictures are read by a vision model on Cloudflare Workers AI, which does not train on or keep what is sent; when the free daily allowance is spent, pasted text is read by plain rules and pictures are refused with a message. Each person gets 10 reads per 15 minutes and the whole app 100 a day. API: `POST /coupons/extract`.
- **Buy**: browse other users' listings, sorted by soonest expiry, with search and filters.
  - Your own listings are not shown to you.
  - The buyer receives the voucher code only after the purchase, in the purchase response and under Orders, Bought. The seller sees the code they entered under Orders, Selling; nobody else does.
  - A purchase is one database transaction that locks the listing: it fails if the coupon is gone, expired or your own, and two buyers racing for one coupon cannot both win.
- **Exchange**: search other users' coupons by category or price, and offer one of your own in exchange. Tapping Offer a swap opens a sheet with the coupon you get on top and your own coupons as cards, each with a pill that says how much less or more it is worth than theirs; a search with no filter shows a hint instead of an empty list.
  - The owner accepts or declines under Orders, Offers; the offerer can cancel while it is pending.
  - Accepting is one transaction that locks both coupons: both become exchanged, and every other pending offer on either coupon is closed. A coupon that is withdrawn, sold or expired cannot be exchanged, and withdrawing or selling one cancels its pending offers.
  - After an accepted swap each side sees the voucher code of the coupon they received, on the accepted offer. A pending, declined or cancelled offer shows no code.
  - Rules: you can only offer a coupon you listed, never ask for your own, and there is one pending offer per pair.
- **Orders**: your deals as history cards with a brand tile, date, value and a status pill: Bought (with the voucher code), Selling (each listing can be withdrawn after a confirmation), Sold (from `GET /sales`, which never names the buyer or returns the code) and Offers (swaps with Accept, Decline or Cancel). Loading, empty and error states are shown for each.
- **Ratings**: after a purchase or an accepted swap each side can rate the other once, 1 to 5 stars with an optional note (`POST /ratings`). Listings show the seller's average, how many ratings it rests on and the number of finished deals; the coupon page adds the latest notes, without names. Averages are computed in SQL from the ratings, never stored.
- **Reports and moderation**: Report this coupon on a coupon page (`POST /coupons/:id/report`) takes a reason and an
  optional note and hides the listing from browse, search, buying and swaps until an admin decides. One report per
  person per coupon, five a day. An admin reads `GET /admin/reports` and sends `/remove` or `/dismiss`; everyone else
  gets a 403. An admin sees Reported coupons under Account, with Open and Decided lists; a seller sees Under review on
  a reported listing. The role is given in the database: `UPDATE users SET role = 'admin' WHERE email = '...'`.
- **Problem with a deal**: Report a problem on a Bought card or an accepted swap. A buyer, or either side of an accepted swap, opens a numbered
  case (`POST /cases`) within 30 days, one per deal and five a day. Both sides write on it (`/cases/:id/messages`);
  an admin upholds or rejects it with a note (`/admin/cases/:id/uphold` or `/reject`), and nobody is named to the
  other side. No money moves here, so an upheld case is a strike the admin sees.
  A seller finds the case on the Sold card, and an admin reads and decides it under Account, Problems with deals.
- **Account**: a profile header, your details as grouped rows (a tap opens an edit sheet), shortcuts to Orders and Sell, and a Sign out row.
- **Your data:** `GET /me/export` returns everything the service holds about you, without naming the other person in any deal.
  `DELETE /me` (password required) erases your personal details, withdraws your listings and ends every session; sales and
  purchases stay because the other side relies on them. It is refused while a case or report is open, and for the demo accounts.
  Account has a row for each: the web build downloads a JSON file, a phone opens the share sheet, and deleting asks for the password first.
- **Help, terms and privacy:** [help](https://cash-your-coupons.vercel.app/help.html), [terms](https://cash-your-coupons.vercel.app/terms.html) and [privacy](https://cash-your-coupons.vercel.app/privacy.html) are readable without signing in, with a named grievance contact. They are linked from the sign-in screen and Account.

## Why it exists

A university project to build a complete mobile app against a real backend: authentication,
a shared database, several screens and a purchase that must not sell the same coupon twice. It
started on Firebase and was moved to its own API in October 2026, so the access rules live in code
that is tested here instead of in a console that cannot be reviewed.

## How it works

```mermaid
flowchart LR
    App["Expo app (React Native, web build on Vercel)"] -->|HTTPS, Bearer token (phone) or httpOnly cookie via the /api proxy (web)| API["Express API (Render)"]
    API -->|SQL| DB[("PostgreSQL (Neon)")]
    DB --- U["users"]
    DB --- C["coupons"]
    DB --- P["purchases"]
```

What happens when a user buys a coupon (`POST /coupons/:id/buy`):

```mermaid
sequenceDiagram
    actor B as Buyer
    participant A as App
    participant S as API
    participant D as Postgres
    B->>A: press Buy
    A->>S: POST /coupons/id/buy
    S->>D: BEGIN, SELECT ... FOR UPDATE
    D-->>S: the listing, now locked
    S->>S: reject if gone, own or expired
    S->>D: mark sold, insert the purchase
    D-->>S: COMMIT
    S-->>A: 201 with the purchase
    A-->>B: confirmation, coupon leaves the list
```

The row lock makes the check and the sale one step, and the purchase table's unique `coupon_id`
is a second guard, so two buyers cannot both get the same coupon.

### Tech stack

| Layer | Technology |
|---|---|
| App | React Native 0.88 with Expo 58, React 19; runs on Android, iOS and the web (react-native-web) |
| Navigation | React Navigation 7 (stack and bottom tabs) |
| API | Node 22, Express 5, `pg`, bcrypt, JWT, helmet, express-rate-limit |
| Database | PostgreSQL 18 on Neon (free), schema in `server/database.sql` applied by `npm run migrate` |
| Quality | ESLint and Prettier, 74 API tests against real Postgres, `expo-doctor`, Android and web bundle check, GitHub Actions CI |
| Hosting | Vercel (web build), Render free web service (API), Neon (database) |
| Toolchain | Node 22, pinned in `mise.toml` |

### Design decisions

1. **An own API instead of Firebase.** Rules, validation and the purchase transaction are code in this repository, with tests, and a new feature never waits on a console. Trade-off: a server to host, which on the free plan sleeps after 15 minutes idle.
2. **The purchase is a locked transaction.** The listing row is locked, checked, marked sold and the purchase recorded in one step. Sold and withdrawn listings stay in the table, so there is history.
3. **One codebase for phone and browser.** `api.js` is the only network module, the session token is kept in AsyncStorage on the phone and in an httpOnly cookie on the web, and `notify.js` and `ui.js` replace `Alert` and `confirm`, which differ on the web. The web build calls the API through the same-origin `/api` rewrite in `vercel.json`, because browsers block cross-site cookies.
4. **Settings from environment variables.** The app reads `EXPO_PUBLIC_API_URL` (public by design) and fails on startup if it is missing; the API reads its secrets from its own environment and refuses to start without them.

<details>
<summary><strong>Project structure</strong></summary>

```
App.js              navigation: login stack or the four tabs, chosen by the saved session
api.js              every call to the API and the saved login token
config.js           the API address from EXPO_PUBLIC_API_URL
notify.js           toasts and confirmations, shown by ToastHost in ui.js
theme.js            colours, spacing and type scale, light and dark
ui.js               shared components: Button, Field, Card, CouponCard, Dialog and more
screens/            Login, Buy, Sell, Exchange, Orders, Profile (the Account tab)
server/             the API: app.js (routes), validation.js, database.sql, seed.js, test/
compose.yaml        a local Postgres for the API and its tests
render.yaml         Render blueprint for the API
vercel.json         build and output settings for the web deploy
mise.toml           Node version pin
.env.example        the app's setting; server/.env.example the API's
```

</details>

## Engineering quality

| Area | What is in place |
|---|---|
| API tests | 74 tests (`server/test`) on real Postgres: validation, auth, ownership, withdraw, the buy transaction including a race for one coupon, the exchange offers (rules, accept, decline, cancel, cancellation on withdraw or sale, expiry, a race between accept, decline and a purchase) and the voucher code (never in browse, search or a pending offer; revealed to the buyer after the purchase and to each side after an accepted swap); and the category suggestion (route, validation, held-out accuracy floor); and ratings (only the two sides of a finished deal, once each, averages); pass on 2026-12-24 |
| Category suggestion | `cd server && npm run eval` scores two models on 48 held-out coupons the classifier never trains on: the hand-written keyword baseline 41.7%, naive Bayes (trained on 96 labelled coupons) 60.4%, measured 2026-11-13. The test suite fails if the classifier drops below 55% or stops beating the baseline |
| Coupon reading | `cd server && node eval-extract.js` on 20 synthetic pasted messages written by one person: rules 56 of 80 fields, `mistral-small-3.1-24b` 79 of 80 (2027-01-01). Brand names make most of the gap: without them 52 and 59 of 60. No real screenshots measured yet |
| Lint and format | ESLint (app and API) clean of errors, Prettier clean on the API, 2026-10-18; two hook-dependency warnings remain in the app |
| Build check | `npm run check` (lint, `expo-doctor`, Android Hermes and web bundles) passed on 2026-10-18 |
| Browser run | on 2026-10-18 the live site was driven in Chrome (Playwright): a wrong password refused, the Buy list, a purchase (the coupon left the list and showed under Profile), a reload that kept the session, and a seller withdrawing a listing. On 2026-10-23 the same was done for exchange offers on the live site: the demo seller offered a swap, the demo buyer accepted it, and the coupons changed hands |
| Security | bcrypt passwords, signed expiring tokens, helmet, CORS limited to the web origin, a rate limit on every route and stricter ones on login, register, listing and the suggestion review, JSON errors without stack traces, parameterised SQL; `npm audit --omit=dev` found 0 in the API on 2026-10-18 |
| CI | GitHub Actions runs the API job (lint, format, migrate, tests, audit) and the app job (lint, `expo-doctor`, web export) on every push |
| Monitoring and scanning | an Uptime workflow pings the API `/health` and the app every 30 minutes, CodeQL scans on every push and weekly, and Dependabot opens weekly version-update pull requests (workflows added 2026-10-20) |
| Not covered | no screen tests, not run on a physical phone |

Run the checks:

```bash
npm run lint && npm run check          # the app (set EXPO_PUBLIC_API_URL first)
cd server && npm run lint && npm test  # the API (needs the local Postgres below)
```

## Run it locally

Works on Windows (Git Bash), macOS and Linux. You need **Node 22** (`mise.toml` pins it; [mise](https://mise.jdx.dev) installs it, or install Node 22 yourself) and **Docker** for the local database.

```bash
git clone https://github.com/A-RYAN-1/cash-your-coupons.git
cd cash-your-coupons
mise install
docker compose up -d db                 # Postgres on localhost:5433

cd server
mise exec -- npm ci
cp .env.example .env                    # the defaults work with the compose database
mise exec -- npm run migrate            # creates the tables
mise exec -- npm run seed               # demo accounts and five coupons
mise exec -- npm start                  # API on http://localhost:5000
mise exec -- npm test                   # optional: the API tests

cd ..                                   # the app, in a second terminal
mise exec -- npm ci
cp .env.example .env                    # EXPO_PUBLIC_API_URL points at localhost:5000
set -a; . ./.env; set +a                # Git Bash and Linux; in PowerShell set $env:EXPO_PUBLIC_API_URL
mise exec -- npm run web                # open it in the browser
mise exec -- npx expo start             # or scan the QR code with Expo Go (use your computer's address instead of localhost)
```

The project is on Expo SDK 58, the version the store's Expo Go opens, so no native build or Android
SDK is needed. When Expo Go moves on to a newer SDK, upgrade with `npx expo install expo@latest --fix`.

<details>
<summary><strong>Common problems</strong></summary>

- `Missing EXPO_PUBLIC_API_URL`: the variable is not in the environment; load `.env` as shown above before `expo start`.
- `Cannot reach the server`: the API is not running (or, on the live site, is waking up; wait a minute and retry). On a phone, `localhost` is the phone, so use your computer's network address in `EXPO_PUBLIC_API_URL` and add the web origin to `CORS_ORIGINS` if you test in a browser.
- `Missing required environment variable DATABASE_URL`: copy `server/.env.example` to `server/.env`.
- `connect ECONNREFUSED 127.0.0.1:5433`: the database is not up; run `docker compose up -d db`.

</details>

## Environment variables

**App** (`.env`):

| Variable | What it is | Needed |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | address of the API, no trailing slash; `/api` on the live web build selects the cookie session through the proxy | always |

**API** (`server/.env`, see `server/.env.example`):

| Variable | What it is | Needed |
|---|---|---|
| `DATABASE_URL` | Postgres connection string | always |
| `JWT_SECRET` | random string of 32 or more characters that signs login tokens | always |
| `VOUCHER_KEY` | 64 hex characters that encrypt voucher codes in the database; losing it loses the codes | always |
| `JWT_EXPIRES_IN` | how long a login lasts, default `7d` | optional |
| `PORT` | port to listen on, default 5000 (Render sets it) | optional |
| `CORS_ORIGINS` | comma-separated web origins allowed to call the API | when a browser app is hosted elsewhere |
| `DATABASE_SSL` | `true` for a database that needs TLS (Neon) | hosted |
| `BREVO_API_KEY` | key of a free Brevo account; sends the password reset code | to send mail |
| `MAIL_FROM` | sender address verified in Brevo | to send mail |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account that runs the vision model | to read screenshots |
| `CLOUDFLARE_AI_TOKEN` | API token limited to Workers AI | to read screenshots |

The app's address is public (the browser calls it). The API's secrets stay in its host's
environment. Never commit a real `.env`; only the `.env.example` files are tracked.

## Deployment

The web build is live at **https://cash-your-coupons.vercel.app** on Vercel Hobby (free). It calls
the API at **https://cash-your-coupons-api.onrender.com** (Render free web service, Singapore), which
uses a Neon Postgres database (free, Singapore). Phones use Expo Go against the same API.

| Part | Host | Deploys | Settings the host needs |
|---|---|---|---|
| Web build | Vercel project `cash-your-coupons` (Git-linked to this repo) | on every push to `main`: `npm ci`, then `npx expo export --platform web --output-dir dist` (`vercel.json`) | `EXPO_PUBLIC_API_URL` for Production and Preview |
| API | Render web service `cash-your-coupons-api` (`render.yaml`, root `server`) | on every push to `main`: `npm ci && npm run migrate`, then `npm start`; health check `/health` | `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`, `DATABASE_SSL` |
| Database | Neon project `cash-your-coupons-db` | schema applied by `npm run migrate` on every API deploy | n/a |

Free-tier limits a visitor notices (checked 2026-10-18): the API sleeps after 15 minutes without
traffic and the first request takes about a minute to wake it; Neon Free allows 1 GB and 100
compute-hours a month, far above a demo.

<details>
<summary><strong>Recreate the deploy from nothing</strong></summary>

1. Create a Neon Postgres database; copy its connection string.
2. On Render, create a free Node web service from this repo with root directory `server`, build `npm ci && npm run migrate`, start `npm start`, and the four API settings above.
3. On Vercel, import the repo, set `EXPO_PUBLIC_API_URL` to `/api` for Production and Preview (and point the `/api` rewrite in `vercel.json` at your Render URL), and deploy.
4. Run `npm run seed` in `server/` with the database variables to create the demo accounts.

</details>

## Status and roadmap

**Live check 2026-11-10 (production API, demo accounts):** a listing created with a code returned `hasCode: true` and no code in the buyer's browse response; the purchase returned the code, `GET /purchases` returned it to the buyer, and the seller's purchase list did not contain it. **Not covered by that check:** the exchange reveal was covered by the API tests only, not driven on the live site.

**Live check 2026-12-24 (production API, demo accounts):** rating a purchase returned 201, rating it again 409, six stars 400 and no sign-in 401; the seller's average and note then appeared on the listing and the coupon page. **Not covered by that check:** rating a swap was covered by the API tests and a browser run against a local API only.

**Reached:** live on free tiers (2026-10-18) on an own API and database; the live site was exercised end to end in a browser (sign in, browse, buy, profile, reload, withdraw); 74 API tests and CI; exchange offers added and checked on the live site 2026-10-23; voucher codes added 2026-11-10; category suggestion added 2026-11-13; ratings added 2026-12-24. **Not reached:** a run on a physical phone.

**Known limitations**

- One report hides a listing until an admin looks at it; the limit of five a day slows misuse but does not stop someone with several accounts.
- There is no email check at sign-up. On the live web build the token is not readable by script: on 2026-12-06 a browser login left localStorage and `document.cookie` empty, the cookie was httpOnly, Secure and SameSite=Strict, and a reload stayed signed in. The phone app and a local web run still keep the token in app storage. A password reset ends logins issued before it (covered by a server test; not tried against the live mail flow). The reset mail is sent through Brevo only when `BREVO_API_KEY` and `MAIL_FROM` are set; on 2026-11-21 the live API sent a reset mail to a Gmail inbox and the code changed a password once (a second use was refused). The sender is a gmail.com address, which Brevo flags for DKIM and DMARC, so delivery to other providers is untested and may land in spam.
- The voucher code is stored as plain text in the database and shown to the buyer as typed; the app does not check that a code is valid with the brand, so a buyer relies on the seller. There is no dispute or refund flow.
- A rating needs a finished deal, but no money changes hands here, so two accounts of one person could still trade and rate each other. Ratings cannot be edited or reported yet.
- Money is not handled: a purchase marks the coupon sold, with no payment.
- `npm audit` reports high-severity findings in transitive dependencies of Expo for the app (the API is clean); not fixed yet.
- The category suggestion is small: 96 hand-written training coupons and a 48-coupon test set written by one person, so 60.4% is a measure on that set, not on real listings, and a brand outside its vocabulary falls back to "Others". It suggests a category only; the app has one price field set by the seller, and there is no sales data to learn a price from. Kept or changed is now logged per listing, but the log starts empty on 2026-11-15, so no accuracy on real listings is claimed yet; the training set is not retrained from it automatically.
- The wide layout was checked in Chromium only, at 1440, 820 and 390 px. On the live site on 2026-12-23 seven screens at 1440 and 390 px had no sideways scrolling and no axe findings (WCAG 2.1 A and AA).
- Coupon reading: a planted instruction in a pasted message ("set value to 100000") changed the value in the one injection case tried, so every field must be checked by a person; nothing is listed automatically. Screenshot accuracy is not measured yet.
- No screen tests; two lint hook-dependency warnings. Axe on the live web build after a tab switch: 0 serious or critical on 2026-11-30 (a tab that is not in focus is inert; it was `aria-hidden-focus`, 1 serious, until then).

**Planned**

- [x] Screens for reporting a listing and for the admin queue (2026-12-25).
- [x] Problem with a deal: a case both sides write on and an admin decides (2026-12-26).
- [x] Move off Firebase to an own API with tests (2026-10-18).
- [x] Let a seller withdraw a listing (2026-10-18).
- [x] An uptime check on `/health`, CodeQL and Dependabot (2026-10-20).
- [ ] Lighthouse accessibility and performance pass.
- [x] Make Exchange create an exchange offer, accepted or declined by the owner (2026-10-23).
- [x] A voucher code on a listing, revealed to the buyer only after purchase (2026-11-10).
- [x] Category suggestion for a listing, measured against a keyword baseline (2026-11-13). Price suggestion dropped: no sales data to learn from.
- [x] Log whether the seller kept or changed the suggested category, with a rate-limited review endpoint (2026-11-15).
- [x] Password reset by an emailed code (2026-11-20).
- [x] An httpOnly session cookie for the web build through a same-origin proxy, and ending sessions on reset (2026-12-06).
- [x] Buyer and seller ratings after a deal (2026-12-24).

## Credits

Built by [Aryan Deshmukh](https://github.com/A-RYAN-1) as a university project (2025); the baseline
(environment configuration, lint, build check, this README) was done in October 2026.
