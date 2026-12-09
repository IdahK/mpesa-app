# AGENTS.md — mpesa-app

Instructions for AI agents (and humans) working in this repository.

## What this project is

Node.js + Express + TypeScript backend for **M-Pesa Daraja STK Push** (sandbox learning).  
Hexagonal / ports-and-adapters: use-cases depend on **ports**; adapters live in **infrastructure**; wiring is in **composition**.

**Start here:** [docs/architecture-and-getting-started.md](./docs/architecture-and-getting-started.md)

## Non-negotiables

1. **Do not put secrets in code or docs.** Use `.env` (gitignored). Update `.env.example` with placeholder keys only.
2. **Do not bypass layers.** Controllers → use-cases → ports. No Prisma/Daraja HTTP inside controllers or use-cases.
3. **Do not hardcode a database in application code.** Persist via repository ports. Choose adapters in `createPersistence()` / `createContainer()`. Default is Postgres (`DB_PROVIDER=postgres` + `DATABASE_URL`).
4. **Prefer Prisma 8** for the Postgres adapter (`@prisma/orm-postgres`, `contract.prisma`, `getDb()`). Never treat this as Prisma 7 (`schema.prisma` + `@prisma/client`).
5. **Never reset/drop the database** to “fix” migrations. Use Prisma 8 migration / update flows.
6. **Security:** protect client payment routes with `X-API-Key`; webhooks with `MPESA_WEBHOOK_SECRET` path segment; keep audit logging; do not return OAuth tokens from `/auth-test`.
7. **Docs stay accurate.** When behavior or structure changes, update the relevant file under `docs/` (and README links if needed).

## Where to change what

| Goal | Touch |
|------|--------|
| New HTTP endpoint | `routes` → controller method → **use-case** → wire in `createContainer()` |
| New DB/Daraja capability | Port method + infrastructure adapter (+ persistence factory if new store) |
| Env / config | `src/config/env.ts` + `.env.example` |
| Boot / DI | `src/composition/container.ts`, `src/infrastructure/persistence/create-persistence.ts` |
| Schema (Postgres) | `src/prisma/contract.prisma` → `prisma contract emit` → migration plan/migrate |

Details: [docs/adding-features.md](./docs/adding-features.md) · [docs/design-patterns.md](./docs/design-patterns.md) · [docs/solid-owasp.md](./docs/solid-owasp.md)

## Layout (short)

```text
src/
  application/     # use-cases
  ports/           # interfaces
  infrastructure/  # Daraja, persistence adapters, audit
  composition/     # DI / createContainer
  controllers/ routes/ middlewares/
  domain/ config/ types/
  prisma/          # contract + getDb() (Postgres only)
```

## Commands

```bash
npm run dev
npx prisma contract emit
npx prisma db migrate --advance-ref db   # when DB_PROVIDER=postgres
```

## Persistence

- `DB_PROVIDER=postgres` (default) — Prisma + `DATABASE_URL`
- `DB_PROVIDER=memory` — in-process maps; Postgres URL may remain in `.env` unused
- Add another DB by implementing repository ports and extending `createPersistence()`

## Cursor rules

Project rules live in [`.cursor/rules/`](./.cursor/rules/) (tracked). They reinforce architecture, Prisma 8, and feature-extension habits for Cursor agents.
