# Architecture: SOLID, OWASP & design patterns

This guide explains how the M-Pesa backend is organized, **why** that shape exists, what we aim to achieve, and which **design patterns** show up in the code.

---

## What we aim to achieve

1. **Clarity for learning** — you can follow one payment action from HTTP → business steps → Safaricom/DB without everything living in one file.
2. **SOLID structure** — each part has a clear job; business logic depends on *contracts* (interfaces), not on Express or Prisma details.
3. **Safer APIs (OWASP-oriented)** — make common mistakes harder: leaked tokens, open STK spam, weak validation, blind polling of Daraja, silent auth failures.

---

## How a request moves through the app

```text
HTTP request
  → routes            (which URL?)
  → middlewares       (API key / webhook secret / validation)
  → controller        (read HTTP, return JSON)
  → use-case          (business steps for that action)
  → ports             (interfaces: “need a gateway”, “need a repo”)
  → infrastructure    (real Daraja HTTP, Prisma, audit logs)
```

### Restaurant analogy (beginner mental model)

| Role | In this app | Job |
|------|-------------|-----|
| Waiter | Controller | Takes the order (HTTP) and serves the plate (JSON). Does not cook. |
| Recipe / process | Use-case (`application/`) | Ordered steps: e.g. “start STK”, “handle callback”. |
| Menu contract | Port (`ports/`) | “We need something that can talk to M-Pesa” — not *how*. |
| Kitchen equipment | Infrastructure | Actual `fetch` to Daraja, Prisma to Postgres, console audit. |
| Manager who assigns staff | `composition/container.ts` | Plugs “need Daraja” into `DarajaHttpClient`, etc. |

---

## Folder map

```text
src/
  domain/              # Pure rules (phone, timestamp, errors) — no Express/Prisma
  ports/               # Interfaces (DIP): DarajaGateway, repositories, AuditLogger
  application/         # Use-cases (SRP): initiate STK, callback, status, auth test
  infrastructure/      # Adapters: Daraja HTTP, Prisma repos, console audit
  composition/         # Composition root (wires interfaces → implementations)
  controllers/         # HTTP only — depends on use-cases
  middlewares/         # Auth, validation, errors
  routes/              # URL → middleware → controller
  config/env.ts        # Typed required configuration
  prisma/              # Contract + shared DB client
```

| Folder | Responsibility |
|--------|----------------|
| `domain/` | Helpers and errors you can reason about without a web server |
| `ports/` | Small interfaces (“plugs”) the app depends on |
| `application/` | One class ≈ one user action |
| `infrastructure/` | Messy I/O: Safaricom HTTP, database, logging |
| `composition/` | Single place that constructs and connects concrete classes |
| `controllers/` | Map `req`/`res` ↔ use-cases |
| `middlewares/` | Cross-cutting guards (auth, validation) |
| `prisma/` | Schema artefacts + `db` connection |

---

## SOLID (how we apply it)

| Principle | Meaning | In this project |
|-----------|---------|-----------------|
| **S**ingle responsibility | One reason to change | Separate use-cases; Daraja client ≠ repositories ≠ audit logger |
| **O**pen/closed | Extend without rewriting core flow | New gateway implements `DarajaGateway`; use-cases stay the same |
| **L**iskov substitution | Implementations honor the contract | Adapters must behave as their port promises |
| **I**nterface segregation | Prefer small interfaces | `DarajaGateway`, `TransactionRepository`, `AuditLogger` — not one mega-service type |
| **D**ependency inversion | Depend on abstractions | Use-cases take ports; `container.ts` injects Prisma/Daraja |

---

## Design patterns used

### 1. Adapter (ports & adapters)

**What it is:** Wrap an external system (Daraja, Postgres, console) behind an interface your app understands.

**Why use it:** Business code should not know `fetch` URLs or Prisma APIs. You can test with a fake adapter later.

**Where:**

| Adapter class | Implements port | File |
|---------------|-----------------|------|
| `DarajaHttpClient` | `DarajaGateway` | `infrastructure/daraja/daraja.client.ts` |
| `PrismaTransactionRepository` | `TransactionRepository` | `infrastructure/persistence/prisma-transaction.repository.ts` |
| `PrismaCallbackLogRepository` | `CallbackLogRepository` | `infrastructure/persistence/prisma-callback-log.repository.ts` |
| `ConsoleAuditLogger` | `AuditLogger` | `infrastructure/security/console-audit.logger.ts` |

Ports live in `src/ports/*.port.ts`.

---

### 2. Factory

**What it is:** A function that **builds** a ready-to-use object (or set of handlers) with its dependencies already plugged in.

**Why use it:** Call sites ask for “a controller” or “routes” without `new`ing every dependency themselves. Easier to wire audit/logging into middleware once.

**Where:**

| Factory | Builds | File |
|---------|--------|------|
| `createContainer()` | Wired use-cases + controller + audit | `composition/container.ts` |
| `createApp(container)` | Express app instance | `app.ts` |
| `createMpesaController(deps)` | HTTP handlers bound to use-cases | `controllers/mpesa.controller.ts` |
| `createPaymentRoutes(controller, audit)` | Express router | `routes/payment.routes.ts` |
| `createRequireApiKey(audit)` | API-key middleware | `middlewares/apiKey.middleware.ts` |
| `createRequireWebhookSecret(audit)` | Webhook secret middleware | `middlewares/webhookSecret.middleware.ts` |

Boot path: `server.ts` → `createContainer()` → `createApp(container)` → `listen`.

---

### 3. Singleton (module singleton)

**What it is:** Ensure **one shared instance** of something expensive or stateful for the whole process.

**Why use it:** One DB pool/client avoids opening many connections; one place to import `db`.

**Where:**

| Singleton | Why | File |
|-----------|-----|------|
| `export const db = postgres(...)` | Shared Prisma/Postgres client for repositories | `prisma/db.ts` |

Related (not a global singleton pattern, but same idea): `createContainer()` builds **one** `DarajaHttpClient` per process. That instance keeps an **in-memory OAuth token cache** so every STK doesn’t re-authenticate.

---

### 4. Strategy

**What it is:** The algorithm or “engine” used for a step can vary, as long as it matches a shared interface. Callers depend on the interface; the concrete strategy is chosen at wiring time (or by a flag).

**Why use it:** Swap *how* something is done (real Daraja vs mock, console audit vs another logger) without rewriting use-cases.

**Where:**

| Strategy surface | Chosen implementation | Used by |
|------------------|----------------------|---------|
| `DarajaGateway` | `DarajaHttpClient` (live Safaricom) | Initiate STK, auth test, status reconcile |
| `TransactionRepository` | `PrismaTransactionRepository` | Persist/read payments |
| `AuditLogger` | `ConsoleAuditLogger` | Security/event trail |
| Status read mode | DB-only vs DB + Daraja query | `GetTransactionStatusUseCase` + `?reconcile=true` |

The first three are classic “inject a strategy via the port.” The status flag is a small runtime strategy: polling the DB often is cheap; calling Daraja query is opt-in to avoid spike-arrest.

---

## OWASP-oriented controls

| Control | Implementation |
|---------|----------------|
| API auth baseline | `X-API-Key` + timing-safe compare |
| Webhook authenticity (best-effort) | Unguessable path secret (`MPESA_WEBHOOK_SECRET`) |
| Abuse / rate limits | Global limiter + stricter STK limiter |
| Input validation | STK body middleware; `checkoutRequestId` format check |
| Security logging | `AuditLogger` — auth failures, STK, webhooks (phones redacted) |
| Sensitive data | No OAuth token in HTTP responses; status omits `rawCallback` |
| Misconfiguration resistance | Required env at boot; helmet; JSON body size limit; quieter errors outside development |
| Injection baseline | Prisma parameterized access |

### Status endpoint (polling)

```http
GET /api/payments/status/{checkoutRequestId}
GET /api/payments/status/{checkoutRequestId}?reconcile=true
```

| Call | Behavior |
|------|----------|
| Without `reconcile` | Return the DB row only (safe to poll) |
| With `reconcile=true` and status `PENDING` | Also call Daraja STK query once |

---

## End-to-end picture (who talks to whom)

```text
You / REST Client          This API                 Safaricom Daraja           Phone
       │                      │                            │                      │
       │  X-API-Key routes    │                            │                      │
       ├─────────────────────►│ use-cases                  │                      │
       │                      ├──── DarajaGateway ────────►│ OAuth / STK / query  │
       │                      │                            ├──── STK prompt ─────►│
       │                      │◄─── webhook (Ngrok) ───────┤◄─── PIN result ──────┤
       │                      ├──── repositories ──────────► PostgreSQL            │
       │◄──── JSON ───────────┤                            │                      │
```

---

## Related docs

- [architecture-and-getting-started.md](./architecture-and-getting-started.md) — **start here** (run guide, diagrams, sequence diagram)  
- [design-patterns.md](./design-patterns.md) — adapter, factory, singleton, strategy (what / why / where + plug-in)  
- [adding-features.md](./adding-features.md) — how to add routes, use-cases, ports, infrastructure  
- [README.md](../README.md) — quick start  
- [mpesa-app-project-guide.md](../mpesa-app-project-guide.md) — endpoints, env, Ngrok overview  
- [ngrok-setup.md](./ngrok-setup.md) — tunnel setup  
- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/) — external reference  
