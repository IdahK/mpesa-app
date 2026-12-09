# M-Pesa Daraja Sandbox Backend Guide

This document explains **how the project is organized**, **how security is maintained**, and **why those patterns exist**. Use it alongside [README.md](./README.md) (quick start) and [mpesa_prisma_database_guide.md](./mpesa_prisma_database_guide.md) (database depth).

---

## 1. What you are building

A small but production-shaped **payment engine**:

1. Authenticate with Safaricom Daraja (OAuth client credentials).
2. Trigger **STK Push** (Lipa Na M-Pesa Express) on a customer phone.
3. Receive an **asynchronous callback** when the customer accepts/cancels/fails.
4. Persist every attempt as `PENDING` → `COMPLETED` / `FAILED` (default: PostgreSQL; selectable via `DB_PROVIDER`).
5. Let a client poll status safely without exposing secrets or raw webhook dumps.

Sandbox URLs are used when `MPESA_ENV=sandbox`.

---

## 2. Tech stack

| Concern | Choice | Why |
|---------|--------|-----|
| Runtime | Node.js 20+ | Common for Kenya fintech APIs and Express tutorials |
| Language | TypeScript (`strict`) | Catch shape mistakes in Daraja JSON early |
| HTTP | Express 5 | Clear middleware pipeline for auth, validation, errors |
| Daraja calls | Native `fetch` | No extra HTTP client; enough for sandbox learning |
| DB | PostgreSQL | ACID ledger-friendly; matches real deployments |
| ORM | Prisma 8 (`contract.prisma`) | Typed models + migration packages under `migrations/app` |
| Dev runner | `tsx watch` | Run TypeScript without a separate build step |
| Tunnel | Ngrok | Daraja must POST to a public HTTPS URL |
| Hardening | helmet, cors, rate-limit, API key, webhook path secret | Practice real payment-API habits even in sandbox |

---

## 3. Project structure (folders & files)

```text
mpesa-app/
├── README.md                      # Quick start + doc index
├── mpesa-app-project-guide.md     # This file (architecture & security)
├── mpesa_prisma_database_guide.md # Schema / Prisma / migrations detail
├── .env                           # Real secrets (gitignored — never commit)
├── .env.example                   # Safe template of required variables
├── .gitignore
├── package.json                   # Scripts + deps; "type": "module"
├── tsconfig.json
├── prisma.config.ts               # Prisma 8 config (contract path, DB URL)
├── test.http                      # Manual API calls (API key header included)
├── migrations/
│   ├── app/                       # Your app’s migration packages
│   │   ├── refs/db.json           # Points at current applied contract hash
│   │   └── <timestamp>_*/         # Each planned migration (migration.ts, ops.json)
│   └── snapshots/                 # Content-addressed contract snapshots
└── src/
    ├── server.ts / app.ts         # Boot + Express
    ├── composition/container.ts   # DIP wiring (ports → adapters → use-cases)
    ├── domain/                    # Pure rules (phone, timestamp, errors)
    ├── ports/                     # Interfaces (Daraja, repos, audit)
    ├── application/               # Use-cases (initiate STK, callback, status)
    ├── infrastructure/            # Daraja client, Prisma repos, audit logger
    ├── routes/ middlewares/ controllers/
    ├── types/mpesa.types.ts
    └── prisma/                    # contract + db client
```

**Start here:** [docs/architecture-and-getting-started.md](./docs/architecture-and-getting-started.md) (run guide, architecture, sequence diagram).  
Also: [docs/solid-owasp.md](./docs/solid-owasp.md) · [docs/design-patterns.md](./docs/design-patterns.md) · [docs/adding-features.md](./docs/adding-features.md).

### Root-level files

| File / folder | Purpose |
|---------------|---------|
| `package.json` | npm scripts (`dev`, `start`, Prisma helpers) and dependencies |
| `prisma.config.ts` | Tells Prisma where `contract.prisma` lives and which DB URL to use |
| `.env` / `.env.example` | Runtime secrets and config; example has **no real credentials** |
| `migrations/` | Replayable schema history for Prisma 8 |
| `test.http` | Copy-paste requests for WebStorm / VS Code REST Client |

### `src/` by responsibility (layered design)

Request flow is intentionally one direction:

```text
HTTP → routes → middlewares → controllers → use-cases → ports
                                              ↓              ↓
                                    infrastructure adapters (Daraja, Prisma, audit)
```

| Folder | Responsibility |
|--------|----------------|
| `config/env.ts` | Typed required config |
| `composition/` | Wire interfaces to implementations |
| `domain/` | Pure helpers/errors |
| `ports/` | Abstractions (DIP) |
| `application/` | Use-cases (business orchestration) |
| `infrastructure/` | Daraja HTTP, Prisma repos, audit logger |
| `controllers/` | HTTP mapping only |
| `middlewares/` | Auth, validation, errors |
| `prisma/` | Contract + DB client |

**Modularity goal:** you can change Daraja request fields in `mpesa.service.ts` without rewriting routes, or tighten auth in middleware without touching STK math.

---

## 4. How a payment request moves through the app

### 4.1 STK Push (client → your API → Daraja)

1. Client sends `POST /api/payments/stkpush` with `X-API-Key`.
2. `requireApiKey` compares the header to `APP_API_KEY` (timing-safe).
3. `validateStkPushRequest` enforces phone, whole-KES amount, account reference.
4. Controller calls `initiateStkPush`.
5. Service: OAuth token (cached) → Nairobi timestamp + STK password → Daraja `processrequest` → insert `Transaction` with `PENDING`.
6. Response returns **ids and status only** (not Daraja secrets, not raw password).

### 4.2 Callback (Daraja → your API)

1. Safaricom POSTs to `/api/payments/webhook/<MPESA_WEBHOOK_SECRET>`.
2. `requireWebhookSecret` rejects unknown path secrets with `401`.
3. Controller always answers **HTTP 200** after accept so Daraja stops retrying.
4. Service writes `CallbackLog`, then updates the matching transaction **only if still `PENDING`** (idempotent under duplicate deliveries).

### 4.3 Status poll (client)

1. `GET /api/payments/status/:checkoutRequestId` with API key.
2. Returns a **public view** of the row (no `rawCallback`).
3. If still `PENDING`, optionally queries Daraja `stkpushquery` for reconciliation hints.

---

## 5. Security: what we do and why

Payment APIs are attractive targets even in sandbox (public Ngrok URLs). Patterns below hide credentials, limit abuse, and keep ledger updates trustworthy.

### 5.1 Secrets stay out of source control and out of the database

| Practice | Where | Why |
|----------|-------|-----|
| Real keys only in `.env` | gitignored | Prevent accidental GitHub leaks |
| `.env.example` has placeholders | committed | Documents required vars without secrets |
| Typed `env` object | `src/config/env.ts` | Missing `MPESA_PASSKEY` fails at startup |
| `MpesaConfig` has **no** consumer secret / passkey columns | `contract.prisma` | DB dumps, Prisma Studio, and SQL logs should not become a second secret store |

Daraja **consumer key/secret**, **passkey**, **APP_API_KEY**, and **webhook secret** are environment-only.

### 5.2 Never expose Daraja tokens or internal payloads over HTTP

| Practice | Why |
|----------|-----|
| `/auth-test` only returns `{ success, message }` after a successful OAuth call | Returning `access_token` would let anyone with the URL act as your Daraja app |
| Status endpoint strips `rawCallback` | Callback JSON can include more than a UI needs; reduce oversharing |
| Error middleware hides `err.message` when `NODE_ENV !== development` | Avoid leaking SQL/Daraja internals to clients |

### 5.3 Authenticate your own API differently from Daraja’s callback

| Route class | Mechanism | Why this pattern |
|-------------|-----------|------------------|
| STK, status, auth-test | Static `X-API-Key` (`APP_API_KEY`) | Simple for learning; blocks anonymous STK spam on a public tunnel |
| Webhook | Unguessable URL segment `MPESA_WEBHOOK_SECRET` | Daraja STK callbacks are **not cryptographically signed**; a secret path is a practical sandbox control so strangers cannot POST fake “COMPLETED” bodies to `/webhook` |

**Callback URL shape (required):**

```text
https://<public-host>/api/payments/webhook/<MPESA_WEBHOOK_SECRET>
```

That full URL is what you put in `MPESA_CALLBACK_URL` (and what Daraja will call).

Comparisons for API key and webhook secret use `crypto.timingSafeEqual` so mismatched lengths/strings are less susceptible to trivial timing guesses.

### 5.4 HTTP hardening middleware (`app.ts`)

| Tool | Role |
|------|------|
| `helmet` | Sensible security headers (XSS/clickjacking-related defaults) |
| `cors` | Restrict browser origins via `CORS_ORIGIN` (use a real origin in production, not `*`) |
| `express-rate-limit` | General limit + stricter limit on `/stkpush` to slow abuse |
| `express.json({ limit: "100kb" })` | Bound body size |
| `x-powered-by` disabled | Slightly less fingerprinting |

### 5.5 Money and validation discipline

| Practice | Why |
|----------|-----|
| `amount` is `Int` in the DB and must be a whole number in the API | Floats are a poor fit for money; silent `Math.ceil` would charge differently than the client sent |
| `MPESA_MAX_AMOUNT` cap | Limits damage if a key leaks in sandbox |
| Phone normalization to `254…` | Daraja expects MSISDN form; invalid numbers fail early with a clear 400 |

### 5.6 Callback integrity & idempotency

| Practice | Why |
|----------|-----|
| Always respond `200` once the webhook is accepted | Non-200 makes Safaricom retry for a long time |
| Persist raw payload in `CallbackLog` first | Audit trail + replay/debug without trusting memory |
| Update transaction only when `status = PENDING` | Concurrent/duplicate callbacks cannot flip COMPLETED twice or overwrite a final state casually |
| Unique `checkoutRequestId` / `merchantRequestId` / `mpesaReceiptNumber` | Database enforces one logical payment identity |

Daraja can still send awkward payloads; treat the webhook as **untrusted input that must match a row you created**, and use status query for reconciliation when unsure.

### 5.7 Token handling inside the service

OAuth access tokens are cached in memory with an early expiry buffer (~60s). That avoids requesting a new token on every STK call **without** writing tokens to disk or returning them to clients.

STK `Password` is Base64(`ShortCode + Passkey + Timestamp`) with timestamp formatted in **`Africa/Nairobi`**, not a hard-coded `+3 hours` offset on `Date.now()`—so host timezone quirks are less likely to break password generation.

---

## 6. Environment variables

See [`.env.example`](./.env.example). Important groups:

| Variable | Purpose |
|----------|---------|
| `DB_PROVIDER` | `postgres` (default) or `memory` — persistence strategy |
| `DATABASE_URL` | PostgreSQL connection (required for `postgres`; keep in `.env` either way) |
| `APP_API_KEY` | Client API protection (`X-API-Key`) |
| `MPESA_WEBHOOK_SECRET` | Path segment for callbacks |
| `MPESA_CONSUMER_KEY` / `MPESA_CONSUMER_SECRET` | Daraja OAuth |
| `MPESA_SHORTCODE` / `MPESA_PASSKEY` | STK password material |
| `MPESA_CALLBACK_URL` | Full public callback URL **including** webhook secret |
| `MPESA_ENV` | `sandbox` or `production` (selects Daraja base URL) |
| `MPESA_MAX_AMOUNT` | Max STK amount (KES) |
| `CORS_ORIGIN` | Browser origin allowlist |
| `NODE_ENV` | Controls verbose vs opaque errors |

Production Daraja base URL used by this app: `https://api.safaricom.co.ke`. Sandbox: `https://sandbox.safaricom.co.ke`.

---

## 7. API reference

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/health` | none | Process liveness |
| `GET` | `/api/payments/auth-test` | `X-API-Key` | Verify Daraja OAuth (no token in body) |
| `POST` | `/api/payments/stkpush` | `X-API-Key` | Start STK Push |
| `GET` | `/api/payments/status/:checkoutRequestId` | `X-API-Key` | Poll transaction |
| `POST` | `/api/payments/webhook/:webhookSecret` | path secret | Daraja callback |

### Example STK body

```json
{
  "phoneNumber": "0712345678",
  "amount": 1,
  "accountReference": "ORDER001",
  "transactionDesc": "Test pay"
}
```

`amount` must be an integer ≥ 1 and ≤ `MPESA_MAX_AMOUNT`.

Use [test.http](./test.http) with your real `APP_API_KEY`.

---

## 8. Database model (short)

| Model | Role |
|-------|------|
| `Transaction` | One STK attempt; amount as **Int** KES; status lifecycle |
| `CallbackLog` | Raw webhook audit log |
| `MpesaConfig` | Optional **non-secret** metadata (name, shortcode, env, callback URL, `isActive`). Runtime Daraja calls still read secrets from `env` |

Full DDL and migration workflow: [mpesa_prisma_database_guide.md](./mpesa_prisma_database_guide.md).

---

## 9. Local callbacks with Ngrok

Step-by-step Windows setup (install, authtoken, PATH, `.env`, common errors): **[docs/ngrok-setup.md](./docs/ngrok-setup.md)**.

Short version:

1. `npm run dev`
2. `ngrok http <PORT>` (default `3000`) — or the full Winget Links path if `ngrok` is not recognized
3. Set `MPESA_CALLBACK_URL=https://<host>/api/payments/webhook/<MPESA_WEBHOOK_SECRET>`
4. Restart Node so `env.ts` reloads
5. Optional: inspect traffic at `http://127.0.0.1:4040`

Free Ngrok hostnames change when the agent restarts—update `.env` each time.

---

## 10. Scripts

```bash
npm run dev              # tsx watch src/server.ts
npm start                # tsx src/server.ts
npm run build            # tsc → dist/ (optional)
npm run contract:emit    # after editing contract.prisma
npm run migration:plan   # plan migration from current db ref
npm run db:migrate       # apply pending migrations
npm run db:update        # reconcile local DB to contract (dev-oriented)
```

After editing `src/prisma/contract.prisma`:

```bash
npx prisma contract emit
npx prisma migration plan --from db   # plus any --delete / --convert flags Prisma asks for
# edit migration.ts if placeholders exist, then:
node migrations/app/<folder>/migration.ts
npx prisma db migrate --advance-ref db
```

---

## 11. Learning checklist

- [ ] STK prompt appears on the sandbox phone  
- [ ] Row appears as `PENDING`, then `COMPLETED` / `FAILED` after PIN / cancel  
- `CallbackLog` stores the raw body  
- [ ] `/auth-test` works with API key and does **not** return a token  
- [ ] Request without `X-API-Key` gets `401`  
- [ ] Wrong webhook secret gets `401`  
- [ ] Fractional `amount` is rejected  

---

## 12. Going beyond sandbox (next hardening)

This project teaches patterns; production usually also adds:

- Real user auth (sessions/JWT) instead of a single shared API key  
- Secrets manager (not a long-lived `.env` on disk)  
- Structured logging without printing passkeys/passwords  
- Stronger webhook trust (IP allowlists, private networking, reconcile-before-fulfill)  
- Idempotency keys on STK creation from the client  
- Separate callback worker / queue if traffic grows  

Keep practicing the core idea: **secrets in env, thin HTTP layer, trusted ledger updates, untrusted callbacks.**
