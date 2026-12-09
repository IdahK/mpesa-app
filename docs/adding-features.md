# Adding routes, use-cases & new functionality

How to extend this M-Pesa backend without breaking the layered design.  
For patterns (adapter, factory, strategy) see [design-patterns.md](./design-patterns.md).  
**Start here:** [architecture-and-getting-started.md](./architecture-and-getting-started.md).  
Also: [solid-owasp.md](./solid-owasp.md) · [design-patterns.md](./design-patterns.md).

---

## Short answer

| You want… | Usually add… |
|-----------|----------------|
| A new HTTP endpoint | Route + controller method + **use-case** + wire in **container** |
| New DB or Daraja capability | Method on a **port** + implementation in **infrastructure** |
| Only HTTP concern (extra header check) | **Middleware** (and maybe attach it on the route) |

**Rule of thumb:**  
New route → usually **use-case + controller + container wiring**.  
Add/change **ports + infrastructure** only when the use-case needs a capability you do not already have.

---

## Recommended order

```text
1. What should the API do?          → route + request/response shape
2. What are the business steps?     → use-case (application/)
3. What does the use-case need?     → existing ports or new port methods
4. How do we talk to DB/Daraja?     → infrastructure implements ports
5. Who builds it?                   → container + controller factory
```

---

## Step-by-step checklist

Example feature: `GET /api/payments/transactions` (list recent payments).

### 1. Route

Add the URL in `src/routes/payment.routes.ts` (or a new router if the file grows):

```typescript
router.get("/transactions", requireApiKey, controller.listTransactions);
```

Decide auth: most payment routes use `requireApiKey`. Webhooks use the path secret middleware instead.

### 2. Use-case (usually yes)

Add a class under `src/application/`, e.g. `list-transactions.use-case.ts`.

- Put **business steps** here (what to fetch, how to filter, what to audit).
- Depend on **ports** (`TransactionRepository`, `AuditLogger`, …), not on Express or Prisma directly.
- Throw `ValidationError` / `NotFoundError` from `src/domain/errors.ts` when appropriate.

### 3. Controller

In `createMpesaController` (`src/controllers/mpesa.controller.ts`):

1. Extend `MpesaControllerDeps` with the new use-case.
2. Add a handler that:
   - reads `req` (params, query, body)
   - calls `deps.listTransactions.execute(...)`
   - returns JSON
   - uses `next(error)` on failure (except webhooks, which often still return `200` to Daraja)

Keep the controller thin: no Daraja password logic, no raw Prisma.

### 4. Ports + infrastructure (only if needed)

| Situation | What to do |
|-----------|------------|
| Existing port method already covers it (e.g. `findByCheckoutRequestId`) | **Reuse** — no new port method |
| New DB operation (e.g. `listRecent`) | Add to `TransactionRepository` port → implement in `PrismaTransactionRepository` |
| New Daraja API | Add to `DarajaGateway` → implement in `DarajaHttpClient` |
| New audit event shape | Extend `AuditEvent` / `AuditLogger` usage as needed |

Ports: `src/ports/`  
Adapters: `src/infrastructure/`

### 5. Wire in the container (plug-in)

In `src/composition/container.ts` → `createContainer()`:

```typescript
const listTransactions = new ListTransactionsUseCase(transactions, audit);

const mpesaController = createMpesaController({
    // ...existing deps
    listTransactions,
});
```

That is the same place strategy implementations are plugged in today (`new DarajaHttpClient()`, Prisma repos, etc.). See [design-patterns.md](./design-patterns.md#where-strategy-implementations-are-plugged-in).

### 6. Docs / tests (recommended)

- Add a sample request to `test.http`
- Mention the route in `README.md` API table if it is a public surface
- Protect with API key unless there is a strong reason not to

---

## Do you always need every layer?

| Kind of change | Use-case? | New port / infra? | Notes |
|----------------|-----------|-------------------|--------|
| Thin liveness (`/health`) | Optional | No | Can stay inline in `app.ts` |
| New business action (list, refund, resend STK) | **Yes** | Only if DB/Daraja cannot already do it | Most common path |
| Extra validation on existing STK body | No new use-case | No | Extend `validatePayment.middleware.ts` |
| Pure HTTP guard (rate limit, header) | No | No | Middleware + attach on route |
| Swap real Daraja for a mock | No new route | New **adapter** implementing existing port | Change only `createContainer()` |

---

## Concrete map of current payment actions

Use this as a template when copying a feature:

| HTTP | Use-case | Port needs |
|------|----------|------------|
| `GET /auth-test` | `TestDarajaAuthUseCase` | `DarajaGateway.getAccessToken` |
| `POST /stkpush` | `InitiateStkUseCase` | `DarajaGateway.initiateStkPush` + `TransactionRepository.createPending` |
| `POST /webhook/:secret` | `ProcessStkCallbackUseCase` | Transaction + callback-log repos |
| `GET /status/:id` | `GetTransactionStatusUseCase` | Transaction repo; optional `DarajaGateway.queryStkPushStatus` |

---

## Common mistakes to avoid

1. **Putting Prisma/`fetch` in the controller** — keep I/O in infrastructure; call use-cases from the controller.
2. **Skipping the container** — if you `new` a use-case inside the controller, you break the composition root and make testing harder.
3. **Growing one mega-port** — add a focused method (or a new small port) instead of one “god” interface.
4. **Auto-calling Daraja on every poll** — prefer DB reads by default; use an explicit flag (like `?reconcile=true`) for expensive external calls.

---

## Related

- [design-patterns.md](./design-patterns.md) — adapter, factory, singleton, strategy + where to plug in  
- [architecture-and-getting-started.md](./architecture-and-getting-started.md) — run guide, diagrams, sequence diagram
- [solid-owasp.md](./solid-owasp.md) — architecture goals and security controls  
- [../test.http](../test.http) — sample requests  
- [../README.md](../README.md) — quick start and API summary  
