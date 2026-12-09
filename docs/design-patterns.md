# Design patterns in this project

Beginner guide to the main patterns used in the M-Pesa backend: **what** each is, **why** we use it, and **where** it appears. Also covers **where strategy implementations are plugged in**.

**Start here:** [architecture-and-getting-started.md](./architecture-and-getting-started.md).  
Also: [solid-owasp.md](./solid-owasp.md) · [adding-features.md](./adding-features.md).

---

## How they fit together (one line)

**Factory** builds the app → injects **Strategy**-shaped **Adapters** behind ports → **Singleton** `db` is what the Prisma adapters use.

---

## 1. Adapter

### What
A class that sits between *your* code and an outside system. Your code talks to a simple interface (a **port**); the adapter translates that into Daraja HTTP, Prisma queries, or console logs.

### Why
Use-cases should not know Safaricom URLs, Prisma APIs, or how logging works. If Daraja or the DB changes, you change the adapter—not every use-case.

### Where

| Adapter class | Implements port | File |
|---------------|-----------------|------|
| `DarajaHttpClient` | `DarajaGateway` | `src/infrastructure/daraja/daraja.client.ts` |
| `PrismaTransactionRepository` | `TransactionRepository` | `src/infrastructure/persistence/prisma-transaction.repository.ts` |
| `PrismaCallbackLogRepository` | `CallbackLogRepository` | `src/infrastructure/persistence/prisma-callback-log.repository.ts` |
| `ConsoleAuditLogger` | `AuditLogger` | `src/infrastructure/security/console-audit.logger.ts` |

Port interfaces live in `src/ports/*.port.ts`.

---

## 2. Factory

### What
A function that **builds** a finished object (or set of handlers) with dependencies already attached.

### Why
Callers do not manually `new` five classes and wire them. One factory returns “ready routes” or “ready controller.” You can inject `audit` into middleware in one place.

### Where

| Factory | Builds | File |
|---------|--------|------|
| `createContainer()` | Wired use-cases + controller + audit | `src/composition/container.ts` |
| `createPersistence(provider)` | Transaction + callback-log repositories for the chosen DB | `src/infrastructure/persistence/create-persistence.ts` |
| `createApp(container)` | Express app instance | `src/app.ts` |
| `createMpesaController(deps)` | HTTP handlers bound to use-cases | `src/controllers/mpesa.controller.ts` |
| `createPaymentRoutes(controller, audit)` | Express router | `src/routes/payment.routes.ts` |
| `createRequireApiKey(audit)` | API-key middleware | `src/middlewares/apiKey.middleware.ts` |
| `createRequireWebhookSecret(audit)` | Webhook secret middleware | `src/middlewares/webhookSecret.middleware.ts` |

**Boot path:**

```text
server.ts → createContainer() → createApp(container) → listen(PORT)
```

---

## 3. Singleton

### What
One shared instance for the whole process (instead of creating many copies).

### Why
A DB client/pool is expensive. One `db` means every repository shares the same connection setup.

### Where

| Singleton | Why | File |
|-----------|-----|------|
| `getDb()` (lazy) | One shared Prisma/Postgres client when `DB_PROVIDER=postgres` | `src/prisma/db.ts` |

**Related:** `createContainer()` builds **one** `DarajaHttpClient` per process. That instance keeps an **in-memory OAuth token cache** so every STK does not re-authenticate.

---

## 4. Strategy

### What
The *how* of a step can change, as long as it matches the same interface. You pick which “engine” to use when wiring (or with a small runtime flag).

### Why
Swap *how* something is done (real Daraja vs a mock, console audit vs another logger) without rewriting use-cases. Same idea for “read DB only” vs “also ask Safaricom.”

### Where

| Strategy surface | Chosen implementation | Used by |
|------------------|----------------------|---------|
| `DarajaGateway` | `DarajaHttpClient` (live Safaricom) | Initiate STK, auth test, status reconcile |
| `TransactionRepository` | `PrismaTransactionRepository` or `MemoryTransactionRepository` | Persist/read payments |
| `CallbackLogRepository` | `PrismaCallbackLogRepository` or `MemoryCallbackLogRepository` | Store raw webhooks |
| `AuditLogger` | `ConsoleAuditLogger` | Security/event trail |
| Status read mode | DB-only vs DB + Daraja query | `GetTransactionStatusUseCase` + `?reconcile=true` |

The first four are classic “inject a strategy via the port.” The status flag is a small **runtime** strategy: polling the DB is cheap; calling Daraja query is opt-in to avoid spike-arrest.

---

## Where strategy implementations are plugged in

### Main plug-in: composition root

**File:** `src/composition/container.ts` → `createContainer()`

This is where concrete strategies are created and passed into use-cases:

```typescript
export function createContainer() {
    const audit = new ConsoleAuditLogger();           // AuditLogger strategy
    const daraja = new DarajaHttpClient();           // DarajaGateway strategy
    const persistence = createPersistence(env.dbProvider); // DB strategy

    const initiateStk = new InitiateStkUseCase(
        daraja,
        persistence.transactions,
        audit
    );
    // ...
}
```

| Port (strategy slot) | Plugged-in implementation |
|----------------------|---------------------------|
| `AuditLogger` | `new ConsoleAuditLogger()` |
| `DarajaGateway` | `new DarajaHttpClient()` |
| `TransactionRepository` / `CallbackLogRepository` | Chosen by `createPersistence(env.dbProvider)` |

`DB_PROVIDER=postgres` (default) → Prisma adapters + your `DATABASE_URL`.  
`DB_PROVIDER=memory` → in-memory maps (Postgres env can stay in `.env` unused).

Use-cases only type against the **ports**; they never `new` the adapters themselves.

The container is started from `src/server.ts`:

```typescript
const container = createContainer();
const app = createApp(container);
```

**To swap a strategy** (e.g. a mock Daraja gateway for tests): change what you `new` in `createContainer()` / `createPersistence()` and pass into the use-case constructors—do not edit the use-case bodies.

**To add another database** (e.g. SQLite adapter): implement the repository ports, add a branch in `createPersistence()`, and optionally a new `DB_PROVIDER` value. Keep Prisma Postgres as one adapter among others.

### Runtime plug-in: status reconcile

Not in the container. The **controller** reads the query string and passes a boolean into the use-case:

```typescript
// controllers/mpesa.controller.ts
const reconcile =
    String(req.query.reconcile ?? "").toLowerCase() === "true";

const result = await deps.getStatus.execute(checkoutRequestId, reconcile);
```

Then `GetTransactionStatusUseCase` chooses DB-only vs DB + Daraja query:

```typescript
if (reconcile && transaction.status === "PENDING") {
    const darajaQuery = await this.daraja.queryStkPushStatus(checkoutRequestId);
    return { transaction, darajaQuery };
}
return { transaction, darajaQuery: undefined };
```

| Call | Strategy |
|------|----------|
| `GET .../status/:id` | DB only |
| `GET .../status/:id?reconcile=true` | DB + Daraja STK query (when `PENDING`) |

---

## Related

- [solid-owasp.md](./solid-owasp.md) — architecture goals, SOLID, OWASP  
- [adding-features.md](./adding-features.md) — how to add routes and use-cases  
- [../README.md](../README.md) — quick start  
