# Getting started & architecture

**Start here** if you are new to this project.  
This page explains—in plain language—what the app does, how to run it, how the pieces fit together, and how a payment moves through the system.

| Audience | What to read |
|----------|----------------|
| Non-technical / product | [What this app does](#1-what-this-app-does-plain-language) → [Big picture diagram](#3-big-picture-who-talks-to-whom) → [Sequence diagram](#5-sequence-diagram-initiation-callback-status) |
| Developer onboarding | [Where to start](#2-where-to-start) → [How to run](#4-how-to-run-the-project-simple-steps) → [High-level design](#6-high-level-design-components) → [Lower-level design](#7-lower-level-design-technical) |
| Extending / patterns | [docs/adding-features.md](./adding-features.md), [docs/design-patterns.md](./design-patterns.md), [docs/solid-owasp.md](./solid-owasp.md) |

---

## 1. What this app does (plain language)

This project is a **backend payment engine** for learning **M-Pesa STK Push** (Lipa Na M-Pesa Online / M-Pesa Express) using Safaricom’s **Daraja sandbox**.

In everyday terms:

1. Something (you, via Postman / `test.http`) asks the app: “Please charge this phone KES 1.”
2. The app asks Safaricom to show a **PIN prompt** on that phone.
3. The customer enters their M-Pesa PIN (or cancels).
4. Safaricom later tells the app “paid” or “failed” by calling a **callback URL**.
5. The app stores the result in a **database** so you can check status later.

There is **no React frontend** in this repo yet. You talk to the API directly. For Safaricom to reach your laptop, you use **Ngrok** (a public HTTPS tunnel).

---

## 2. Where to start

Suggested order for a new person:

1. Read this page (especially diagrams).
2. Copy `.env.example` → `.env` and fill Daraja + database values ([§4](#4-how-to-run-the-project-simple-steps)).
3. Run the server (`npm run dev`).
4. Set up Ngrok ([docs/ngrok-setup.md](./ngrok-setup.md)).
5. Hit `/health`, then `/auth-test`, then `/stkpush` using [test.http](../test.http).
6. When curious about code structure, read [§6](#6-high-level-design-components) and [§7](#7-lower-level-design-technical).
7. When adding features, use [adding-features.md](./adding-features.md).

---

## 3. Big picture: who talks to whom

```text
┌──────────────┐     HTTPS/HTTP      ┌─────────────────────┐
│  You         │ ──────────────────► │  This API           │
│  (test.http) │ ◄────────────────── │  (Express on        │
└──────────────┘     JSON responses  │   localhost:PORT)   │
                                     └──────────┬──────────┘
                                                │
                    ┌───────────────────────────┼───────────────────────────┐
                    │                           │                           │
                    ▼                           ▼                           ▼
           ┌────────────────┐        ┌──────────────────┐        ┌─────────────────┐
           │  PostgreSQL    │        │  Safaricom       │        │  Ngrok          │
           │  (transactions │        │  Daraja sandbox  │        │  (public URL    │
           │   & callbacks) │        │  OAuth + STK     │◄───────│   for webhooks) │
           └────────────────┘        └────────┬─────────┘        └────────▲────────┘
                                              │                           │
                                              │  STK prompt               │ callback
                                              ▼                           │
                                     ┌──────────────────┐                 │
                                     │  Customer phone  │─────────────────┘
                                     │  (M-Pesa PIN)    │   (Safaricom → Ngrok → API)
                                     └──────────────────┘
```

**Non-technical reading:** You talk to *our* server. Our server talks to *Safaricom* and the *database*. Safaricom talks to the *customer’s phone*, then calls us back through *Ngrok*.

---

## 4. How to run the project (simple steps)

### Prerequisites

- Node.js 20+
- PostgreSQL (15+) or a hosted Postgres URL (e.g. Supabase)
- Free [Safaricom Daraja](https://developer.safaricom.co.ke/) sandbox app (Consumer Key, Secret, Passkey, Shortcode `174379`)
- Ngrok (for callbacks) — see [ngrok-setup.md](./ngrok-setup.md)

### Step A — Install dependencies

```bash
cd mpesa-app
npm install
```

### Step B — Configure environment

```bash
cp .env.example .env
```

Edit `.env` (never commit this file):

| Variable | Simple meaning |
|----------|----------------|
| `DB_PROVIDER` | `postgres` (default) or `memory` — app stays DB-agnostic via ports |
| `DATABASE_URL` | Where Postgres lives (required for `postgres`; keep it even if you try `memory`) |
| `PORT` | Local port (often `8000` or `3000`) |
| `APP_API_KEY` | Secret you invent; send as `X-API-Key` |
| `MPESA_WEBHOOK_SECRET` | Secret path segment for Safaricom callbacks |
| `MPESA_CONSUMER_KEY` / `SECRET` | From Daraja My Apps |
| `MPESA_SHORTCODE` | Sandbox: usually `174379` |
| `MPESA_PASSKEY` | From Daraja simulator test credentials |
| `MPESA_CALLBACK_URL` | Full Ngrok URL including webhook secret (see below) |
| `MPESA_ENV` | `sandbox` for learning |

Generate long random strings for `APP_API_KEY` and `MPESA_WEBHOOK_SECRET` yourself (they are not from Safaricom).

### Step C — Prepare the database

```bash
npx prisma contract emit
npx prisma db migrate --advance-ref db
```

### Step D — Start the API

```bash
npm run dev
```

You should see something like: `Server running on http://localhost:8000` (or your `PORT`).

### Step E — Start Ngrok (second terminal)

Match your port:

```powershell
ngrok http 8000
```

Copy the HTTPS forwarding host, then set:

```env
MPESA_CALLBACK_URL="https://YOUR-NGROK-HOST/api/payments/webhook/YOUR_MPESA_WEBHOOK_SECRET"
```

**Restart** `npm run dev` after changing `.env`.

### Step F — Smoke test

1. Browser or REST client: `GET http://localhost:PORT/health` → `{ "status": "ok" }`
2. With header `X-API-Key: <APP_API_KEY>`: `GET /api/payments/auth-test` → `Daraja OAuth OK`
3. `POST /api/payments/stkpush` with phone/amount (see `test.http`)
4. Poll `GET /api/payments/status/{checkoutRequestId}` (add `?reconcile=true` only when you intentionally want a Daraja query)

More Ngrok troubleshooting: [ngrok-setup.md](./ngrok-setup.md).

---

## 5. Sequence diagram (initiation, callback, status)

This diagram shows the three phases of a payment in time order: **start STK**, **Safaricom callback**, **client status check**.

![M-Pesa STK Push — Initiation, Callback, and Status Poll](./sequence-stk-push.png)

*(Same image also saved as `M-Pesa STK Push — Initiation, Callback, and Status Poll.png`.)*

### How to read it (non-technical)

1. **Initiation** — We ask Safaricom to prompt the phone; we save a “waiting” (`PENDING`) record; we tell the caller “accepted.”
2. **Callback** — After PIN (or cancel), Safaricom calls us back; we update the record to success or failed.
3. **Status poll** — The caller asks “what happened?”; we mainly answer from our database (optionally we can also ask Safaricom again).

### Map diagram ideas → this codebase

| Idea on the diagram | In this repo |
|---------------------|--------------|
| Client / caller | You via `test.http` or Postman (not a built-in frontend) |
| Payment API / Controller | `src/controllers/mpesa.controller.ts` + routes/middlewares |
| Use case | `src/application/*use-case.ts` |
| Daraja / M-Pesa port + infrastructure | `src/ports/daraja.port.ts` + `src/infrastructure/daraja/daraja.client.ts` |
| Database | Chosen by `DB_PROVIDER` → `createPersistence()` (default: PostgreSQL via Prisma) |
| Tunnel for callbacks | Ngrok → `POST /api/payments/webhook/:webhookSecret` |

---

## 6. High-level design (components)

### 6.1 Architecture style (simple)

The app uses a **layered / ports-and-adapters** style:

- **Outside:** HTTP (Express), Safaricom, Postgres  
- **Inside:** use-cases (business steps) that depend on **ports** (interfaces)  
- **Adapters:** real implementations (Daraja HTTP client, Prisma repos) plugged in at startup  

```text
                    ┌─────────────────────────────────────┐
                    │           Express (HTTP)            │
                    │  routes → middlewares → controller  │
                    └─────────────────┬───────────────────┘
                                      │
                                      ▼
                    ┌─────────────────────────────────────┐
                    │         Application (use-cases)     │
                    │  Initiate STK / Callback / Status   │
                    └─────────────────┬───────────────────┘
                                      │ depends on
                                      ▼
                    ┌─────────────────────────────────────┐
                    │              Ports                  │
                    │  DarajaGateway · Repositories · Audit│
                    └─────────────────┬───────────────────┘
                                      │ implemented by
                                      ▼
                    ┌─────────────────────────────────────┐
                    │          Infrastructure             │
                    │  DarajaHttpClient · Prisma · Logger │
                    └─────────────┬───────────┬───────────┘
                                  │           │
                                  ▼           ▼
                            Safaricom      PostgreSQL
```

**Why this shape:** business rules stay readable; swapping a mock Daraja client for tests (later) does not rewrite the whole app. Wiring happens in `src/composition/container.ts`.

### 6.2 Main building blocks

| Component | Role (plain language) | Code home |
|-----------|----------------------|-----------|
| Config | Loads secrets and settings; fails if required env is missing | `src/config/env.ts` |
| Composition root | “Plugs” real Daraja/DB/audit into use-cases | `src/composition/container.ts` |
| Routes | Declares URLs | `src/routes/payment.routes.ts` |
| Middlewares | API key, webhook secret, body validation, errors | `src/middlewares/` |
| Controllers | HTTP in → use-case → JSON out | `src/controllers/` |
| Use-cases | Business steps for one action | `src/application/` |
| Domain helpers | Phone format, timestamps, typed errors | `src/domain/` |
| Ports | Interfaces (contracts) | `src/ports/` |
| Infrastructure | Daraja HTTP, persistence adapters, audit logger | `src/infrastructure/` |
| Persistence factory | Picks Postgres or memory repositories | `src/infrastructure/persistence/create-persistence.ts` |
| Prisma / Postgres | Contract + lazy client (`getDb`) when provider is postgres | `src/prisma/` |

### 6.3 API surface (what callers use)

| Method | Path | Who calls it | Auth |
|--------|------|--------------|------|
| `GET` | `/health` | Anyone checking the process is up | None |
| `GET` | `/api/payments/auth-test` | You | `X-API-Key` |
| `POST` | `/api/payments/stkpush` | You | `X-API-Key` |
| `GET` | `/api/payments/status/:checkoutRequestId` | You | `X-API-Key` |
| `POST` | `/api/payments/webhook/:webhookSecret` | Safaricom (via Ngrok) | Path secret |

Status polling:

- Default: database only  
- `?reconcile=true`: also query Daraja if still `PENDING` (use sparingly)

---

## 7. Lower-level design (technical)

### 7.1 Request path (sync STK)

```text
POST /stkpush
  → rate limit
  → requireApiKey
  → validateStkPushRequest
  → createMpesaController.triggerStkPush
  → InitiateStkUseCase.execute
       → DarajaGateway.initiateStkPush
            → OAuth (cached token) + STK processrequest
       → TransactionRepository.createPending (status PENDING)
       → AuditLogger STK_INITIATED
  → HTTP 200 { checkoutRequestId, … }
```

Meanwhile Safaricom pushes the STK UI to the phone (async, outside our process).

### 7.2 Callback path (async completion)

```text
Safaricom → Ngrok → POST /webhook/:secret
  → requireWebhookSecret
  → ProcessStkCallbackUseCase
       → CallbackLog create (raw body)
       → find Transaction by CheckoutRequestID
       → if PENDING: update COMPLETED/FAILED (idempotent) + mark log processed
  → always HTTP 200 { ResultCode: 0, ResultDesc: "Accepted" }
```

Always returning `200` to Safaricom reduces endless retries; processing errors are logged/audited.

### 7.3 Status path

```text
GET /status/:checkoutRequestId[?reconcile=true]
  → requireApiKey
  → GetTransactionStatusUseCase
       → validate id format
       → load Transaction
       → optional Daraja stkpushquery if reconcile && PENDING
  → public JSON (no rawCallback)
```

### 7.4 Data stored

| Model | Purpose |
|-------|---------|
| `Transaction` | One STK attempt: phone, amount (int KES), ids, status, receipt fields |
| `CallbackLog` | Raw webhook payloads for audit / replay safety |
| `MpesaConfig` | Optional non-secret metadata only (secrets stay in `.env`) |

### 7.5 Patterns & principles (pointers)

| Topic | Doc |
|-------|-----|
| Adapter, factory, singleton, strategy + plug-in point | [design-patterns.md](./design-patterns.md) |
| SOLID + OWASP controls | [solid-owasp.md](./solid-owasp.md) |
| Adding a new route/use-case | [adding-features.md](./adding-features.md) |

**Plug-in point for strategies:** `createContainer()` in `src/composition/container.ts` constructs `DarajaHttpClient`, `ConsoleAuditLogger`, and persistence via `createPersistence(env.dbProvider)`, then injects them into use-cases. Your Postgres URL stays in `.env`; only the chosen adapter uses it.

### 7.6 Security (short)

- Client routes: shared `APP_API_KEY` (`X-API-Key`)
- Webhook: unguessable URL segment (`MPESA_WEBHOOK_SECRET`)
- Helmet, CORS, rate limits, JSON size limit
- No OAuth access token returned from `/auth-test`
- Audit log for auth failures / STK / webhooks (phones redacted)

---

## 8. Lower-level design (non-technical companion)

Think of the system as a **restaurant**:

| Role | Meaning |
|------|---------|
| Waiter | Controller — takes your order (HTTP) and brings the plate (JSON) |
| Recipe | Use-case — the steps to start a payment or handle a callback |
| Menu contract | Port — “we need a way to talk to M-Pesa,” without saying how |
| Kitchen equipment | Infrastructure — actual calls to Safaricom and the database |
| Manager | Container — assigns which kitchen tools the recipes use |
| Guest’s phone | Customer M-Pesa PIN prompt |
| Courier from Safaricom | Ngrok webhook delivering “paid / failed” |

You do not need to know TypeScript to understand the story: **ask → prompt → PIN → callback → saved result → status check**.

---

## 9. Doc map

| Document | Use when |
|----------|----------|
| **This file** | First orientation, run steps, architecture + sequence diagram |
| [../AGENTS.md](../AGENTS.md) | Instructions for AI agents working in this repo |
| [ngrok-setup.md](./ngrok-setup.md) | Tunnel install and callback URL issues |
| [solid-owasp.md](./solid-owasp.md) | SOLID & security design goals |
| [design-patterns.md](./design-patterns.md) | Adapter / factory / singleton / strategy |
| [adding-features.md](./adding-features.md) | Extending routes and business logic |
| [../mpesa-app-project-guide.md](../mpesa-app-project-guide.md) | Deeper project guide |
| [../mpesa_prisma_database_guide.md](../mpesa_prisma_database_guide.md) | Database / Prisma details |
| [../test.http](../test.http) | Sample API calls |
| [../.env.example](../.env.example) | Env template |

---

## 10. Scripts cheat sheet

```bash
npm run dev              # develop (tsx watch)
npm start                # run server
npm run contract:emit    # after editing contract.prisma
npm run migration:plan   # plan DB migration
npm run db:migrate       # apply migrations
```
