# Mpesa backend Integration Backend App

Learning backend for **M-Pesa Daraja** (sandbox): STK Push, OAuth, webhooks, and transaction persistence with **Node.js**, **Express**, **TypeScript**, and **Prisma 8** on PostgreSQL.

## Start here

**New to the project?** Read this first:

→ **[docs/architecture-and-getting-started.md](./docs/architecture-and-getting-started.md)**

**AI / agent instructions:** [AGENTS.md](./AGENTS.md) · Cursor rules in [`.cursor/rules/`](./.cursor/rules/)

It covers (for technical and non-technical readers):

- What the app does in plain language  
- Where to start and **how to run** it  
- Big-picture and component diagrams  
- The **sequence diagram** (initiation → callback → status)  
- High-level and lower-level design  

## Quick start

```bash
npm install
cp .env.example .env   # fill all required values (keep DATABASE_URL for Postgres)
npx prisma contract emit
npx prisma db migrate --advance-ref db   # when DB_PROVIDER=postgres
npm run dev
```

Persistence is selected with `DB_PROVIDER` (`postgres` default, or `memory`). Use-cases talk only to repository ports, so the app stays database-agnostic while your Postgres env values remain valid.

Expose callbacks with Ngrok (use your real `PORT`, often `8000`):

→ **[docs/ngrok-setup.md](./docs/ngrok-setup.md)**

```text
MPESA_CALLBACK_URL=https://<ngrok-host>/api/payments/webhook/<MPESA_WEBHOOK_SECRET>
```

Restart the server after changing `.env`.

## Docs

| Document | What it covers |
|----------|----------------|
| [docs/architecture-and-getting-started.md](./docs/architecture-and-getting-started.md) | **Start here** — run guide, architecture, sequence diagram |
| [docs/solid-owasp.md](./docs/solid-owasp.md) | SOLID & **OWASP** goals |
| [docs/design-patterns.md](./docs/design-patterns.md) | Adapter / factory / singleton / strategy |
| [docs/adding-features.md](./docs/adding-features.md) | How to add routes and use-cases |
| [docs/ngrok-setup.md](./docs/ngrok-setup.md) | Ngrok install & callback URL |
| [mpesa-app-project-guide.md](./mpesa-app-project-guide.md) | Project guide (API, env, security) |
| [mpesa_prisma_database_guide.md](./mpesa_prisma_database_guide.md) | Prisma / PostgreSQL |
| [test.http](./test.http) | Sample HTTP requests |
| [.env.example](./.env.example) | Env template |

## API (summary)

| Method | Path | Auth |
|--------|------|------|
| `GET` | `/health` | none |
| `GET` | `/api/payments/auth-test` | `X-API-Key` |
| `POST` | `/api/payments/stkpush` | `X-API-Key` |
| `GET` | `/api/payments/status/:checkoutRequestId` | `X-API-Key` |
| `POST` | `/api/payments/webhook/:webhookSecret` | path secret |

Protected routes need header: `X-API-Key: <APP_API_KEY>`.

## Scripts

```bash
npm run dev              # watch mode
npm start                # run server
npm run contract:emit    # regenerate contract.json / contract.d.ts
npm run migration:plan   # plan a new Prisma 8 migration
npm run db:migrate       # apply migrations
```
