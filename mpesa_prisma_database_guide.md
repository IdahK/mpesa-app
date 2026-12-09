# Complete M-Pesa Database & Prisma Setup Guide

This guide covers PostgreSQL + Prisma 8 for **mpesa-app**. For folder layout, API security patterns, and request flow, start with [README.md](./README.md) and [mpesa-app-project-guide.md](./mpesa-app-project-guide.md).

While examples reference **Supabase**, the architecture works with any standard PostgreSQL provider (Neon, AWS RDS, Railway, self-hosted Postgres).

---

## 1. Database Description & Design

### Architecture Overview
* **Database Engine:** PostgreSQL (`public` schema)
* **ORM / Schema Management:** Prisma (Contract-based migrations via `src/prisma/contract.json` and `migrations/app`)
* **Design Paradigm:** Relational data model using text/UUID primary keys, automatic UTC timestamps (`timestamptz(3)`), strict uniqueness constraints on Daraja API identifiers, and indexed foreign keys.

### Core Entities & Relationships
1. **`MpesaConfig`**: Optional **non-secret** business metadata (name, environment, shortcode, transaction type, callback URL, `isActive`). Consumer secrets and passkeys are **not** stored here — they live in `.env` / a secret manager. See [mpesa-app-project-guide.md](./mpesa-app-project-guide.md) § Security.
2. **`Transaction`**: Records every STK Push attempt: phone, **integer** amount (KES), account reference, status (`PENDING` / `COMPLETED` / `FAILED`), and Safaricom receipt numbers.
   * **Relationship:** Many-to-One with `MpesaConfig` (`Transaction.configId` -> `MpesaConfig.id`), optional.
3. **`CallbackLog`**: Audit log of raw JSON payloads from Daraja callbacks, for idempotent processing and debugging.

> Current contract source: `src/prisma/contract.prisma` (Prisma 8). Migrations live under `migrations/app/`.

---

## 2. Data Tables, DDL & Constraints

After init + the hardening migration (`20261207T1743_migration`), the live shape is approximately:

```sql
CREATE SCHEMA IF NOT EXISTS "public";

-- 1. CallbackLog Table
CREATE TABLE "public"."CallbackLog" (
  "id" text NOT NULL,
  "checkoutRequestId" text,
  "payload" text NOT NULL,
  "processed" bool DEFAULT false NOT NULL,
  "createdAt" timestamptz(3) DEFAULT (now()) NOT NULL,
  PRIMARY KEY ("id")
);

-- 2. MpesaConfig Table (no consumerSecret / passkey / consumerKey)
CREATE TABLE "public"."MpesaConfig" (
  "id" text NOT NULL,
  "name" text NOT NULL,
  "environment" text DEFAULT 'sandbox' NOT NULL,
  "shortCode" text NOT NULL,
  "callbackUrl" text NOT NULL,
  "transactionType" text DEFAULT 'CustomerPayBillOnline' NOT NULL,
  "isActive" bool DEFAULT false NOT NULL,
  "createdAt" timestamptz(3) DEFAULT (now()) NOT NULL,
  "updatedAt" timestamptz(3) NOT NULL,
  PRIMARY KEY ("id")
);

-- 3. Transaction Table (amount is integer KES)
CREATE TABLE "public"."Transaction" (
  "id" text NOT NULL,
  "configId" text,
  "merchantRequestId" text NOT NULL,
  "checkoutRequestId" text NOT NULL,
  "mpesaReceiptNumber" text,
  "phoneNumber" text NOT NULL,
  "amount" int4 NOT NULL,
  "accountReference" text NOT NULL,
  "transactionDate" text,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "resultCode" int4,
  "resultDesc" text,
  "rawCallback" text,
  "createdAt" timestamptz(3) DEFAULT (now()) NOT NULL,
  "updatedAt" timestamptz(3) NOT NULL,
  PRIMARY KEY ("id")
);

-- Unique Constraints (Prevent duplicate Daraja transaction records)
ALTER TABLE "public"."Transaction" ADD CONSTRAINT "Transaction_checkoutRequestId_key" UNIQUE ("checkoutRequestId");
ALTER TABLE "public"."Transaction" ADD CONSTRAINT "Transaction_merchantRequestId_key" UNIQUE ("merchantRequestId");
ALTER TABLE "public"."Transaction" ADD CONSTRAINT "Transaction_mpesaReceiptNumber_key" UNIQUE ("mpesaReceiptNumber");

-- Indexes & Foreign Keys
CREATE INDEX "Transaction_configId_idx_4b01acb6" ON "public"."Transaction" ("configId");

ALTER TABLE "public"."Transaction"
  ADD CONSTRAINT "Transaction_configId_fkey"
  FOREIGN KEY ("configId")
  REFERENCES "public"."MpesaConfig" ("id");
```

### Constraint Summary
| Table | Column(s) | Constraint Type | Purpose |
| :--- | :--- | :--- | :--- |
| `CallbackLog` | `id` | `PRIMARY KEY` | Unique identifier for each incoming webhook log. |
| `MpesaConfig` | `id` | `PRIMARY KEY` | Unique identifier for each Daraja API configuration. |
| `Transaction` | `id` | `PRIMARY KEY` | Internal unique transaction ID. |
| `Transaction` | `checkoutRequestId` | `UNIQUE` | Matches Safaricom STK Push `CheckoutRequestID` 1:1. |
| `Transaction` | `merchantRequestId` | `UNIQUE` | Matches Safaricom STK Push `MerchantRequestID` 1:1. |
| `Transaction` | `mpesaReceiptNumber` | `UNIQUE` | Prevents duplicate processing of the same M-Pesa receipt (e.g., `QWE123RTY4`). |
| `Transaction` | `configId` | `FOREIGN KEY` & `INDEX` | Links transaction to `MpesaConfig(id)` and optimizes config-level queries. |

---

## 3. Environment Setup Guide

Create a `.env` from [`.env.example`](./.env.example) (`.env` is gitignored). Daraja credentials and API/webhook secrets are **required in env**, not loaded from `MpesaConfig`.

```env
DATABASE_URL=""
DIRECT_URL=""            # optional; prisma.config may fall back to DATABASE_URL

NODE_ENV="development"
PORT="3000"
APP_API_KEY=""
MPESA_WEBHOOK_SECRET=""
CORS_ORIGIN="*"

MPESA_ENV="sandbox"
MPESA_SHORTCODE="174379"
MPESA_CONSUMER_KEY=""
MPESA_CONSUMER_SECRET=""
MPESA_PASSKEY=""
MPESA_TRANSACTION_TYPE="CustomerPayBillOnline"
MPESA_MAX_AMOUNT="70000"
# Must include webhook secret path:
# https://<host>/api/payments/webhook/<MPESA_WEBHOOK_SECRET>
MPESA_CALLBACK_URL=""
```

---

## 4. Connection Setup (Database Agnostic & Supabase Example)

### General PostgreSQL Format
```text
postgresql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DATABASE>?schema=public
```
*(Note: If your password contains special characters like `@`, `#`, `$`, or `%`, URL-encode them first.)*

### Example: Connecting to Supabase
1. Open your Supabase Dashboard and go to **Project Settings** -> **Database** (or click **Connect** in the top toolbar).
2. Under **Connection String**, choose **URI**:
   * **Transaction Pooler (Port `6543`):** Use for `DATABASE_URL` in serverless or high-concurrency environments. Append `?pgbouncer=true` if using PgBouncer in transaction mode:
     ```env
     DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true"
     ```
   * **Direct Connection / Session Pooler (Port `5432`):** Use for `DIRECT_URL` so Prisma migrations have full session-level DDL support:
     ```env
     DIRECT_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres"
     ```
3. **Verify Visibility in Supabase:** Once connected and migrated, open the **Table Editor**, ensure the schema dropdown at the top-left is set to **`public`**, and verify `CallbackLog`, `MpesaConfig`, and `Transaction` are visible.

### Switching to Other Providers (Neon, AWS RDS, Local Postgres)
* **Local PostgreSQL:** Both `DATABASE_URL` and `DIRECT_URL` can point to `postgresql://postgres:password@localhost:5432/mpesa_db?schema=public`.
* **Neon / Railway / Render:** Copy the standard PostgreSQL URI into `DATABASE_URL` (and `DIRECT_URL` if no separate pooler URL is provided).

---

## 5. Prisma Schema & Client Setup

### Prisma 8 contract (`src/prisma/contract.prisma`)

This project uses Prisma 8. Edit the contract below, then `npx prisma contract emit` (do not hand-edit `contract.json` / `contract.d.ts`).

```prisma
// use prisma-8

/// Non-secret metadata only — secrets stay in environment variables.
model MpesaConfig {
  id              String        @id @onCreate(uuid())
  name            String
  environment     String        @default("sandbox")
  shortCode       String
  transactionType String        @default("CustomerPayBillOnline")
  callbackUrl     String
  isActive        Boolean       @default(false)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @onCreate(now()) @onUpdate(now())
  transactions    Transaction[]
}

model Transaction {
  id                 String       @id @onCreate(uuid())
  configId           String?
  config             MpesaConfig? @relation(fields: [configId], references: [id])
  phoneNumber        String
  amount             Int
  accountReference   String
  merchantRequestId  String       @unique
  checkoutRequestId  String       @unique
  status             String       @default("PENDING")
  mpesaReceiptNumber String?      @unique
  resultCode         Int?
  resultDesc         String?
  transactionDate    String?
  rawCallback        String?
  createdAt          DateTime     @default(now())
  updatedAt          DateTime     @onCreate(now()) @onUpdate(now())
}

model CallbackLog {
  id                String   @id @onCreate(uuid())
  checkoutRequestId String?
  payload           String
  processed         Boolean  @default(false)
  createdAt         DateTime @default(now())
}
```

### Runtime client (`src/prisma/db.ts`)

Prisma 8 wires the client from the emitted contract (not `@prisma/client`):

```typescript
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d.js";
import contractJson from "./contract.json" with { type: "json" };
import { env } from "../config/env";

export const contract = contractFromJson<Contract>(contractJson);

export const db = postgres({
  contract,
  url: env.databaseUrl,
});
```

Import `db` from `../prisma/db` in services/controllers. After contract edits, run `npx prisma contract emit` so `contract.json` / `contract.d.ts` stay in sync.

---

## 6. Prisma Contracts & Migrations Workflow

Your project uses Prisma's **contract-based migration workflow**, separating schema planning from execution:

* **Contract File (`src/prisma/contract.json`):** Represents the compiled target state of your database schema.
* **Migration Directory (`migrations/app/`):** Stores timestamped migration folders (e.g., `migrations/app/20261207T1233_init`) containing the DDL SQL scripts and state hashes.

### Standard Migration Lifecycle
1. Edit `src/prisma/contract.prisma`, then emit:
   ```bash
   npx prisma contract emit
   ```
2. Plan a migration from the current `db` ref (add `--delete` / `--convert` when Prisma asks):
   ```bash
   npx prisma migration plan --from db
   ```
3. If `migration.ts` has placeholders, fill them, then self-emit:
   ```bash
   node migrations/app/<timestamp>_*/migration.ts
   ```
4. Apply and advance the ref:
   ```bash
   npx prisma db migrate --advance-ref db
   ```

---

## 7. Terminal Commands Reference

| Command | Workflow / Mode | Description |
| :--- | :--- | :--- |
| `npx prisma migration plan --name init` | Contract Workflow | Generates a local migration plan and DDL preview from `src/prisma/contract.json`. |
| `npx prisma db migrate` | Contract Workflow | Executes planned migrations in `migrations/app` against the target database. |
| `npx prisma db init` / `db update` / `db sign` | Contract Workflow | Initializes, updates, or signs a database reference when adopting an existing DB. |
| `npx prisma migrate dev --name <name>` | Standard CLI | Creates and applies a migration in one step during local development. |
| `npx prisma migrate deploy` | Standard CLI (CI/CD) | Applies all pending migrations in production environments without prompting. |
| `npx prisma generate` | Both | Generates/updates `@prisma/client` TypeScript definitions. |
| `npx prisma studio` | Both | Launches a local web GUI (`http://localhost:5555`) to inspect `MpesaConfig`, `Transaction`, and `CallbackLog` rows. |
| `npx prisma db pull` | Both | Introspects a live database and updates your local Prisma schema. |

---

## 8. Troubleshooting Common Errors

### 1. Tables Don't Appear in Supabase After Running `migration plan`
* **Symptom:** `npx prisma migration plan` succeeds and prints `CREATE TABLE` DDL, but Supabase Table Editor shows no tables.
* **Cause:** `migration plan` only generates local migration files; it does not connect to or execute SQL on the remote database.
* **Fix:** Run `npx prisma db migrate` (or `npx prisma migrate deploy` in standard Prisma) to execute the SQL on Supabase, then refresh the `public` schema in the Table Editor.

### 2. `No db ref set — planning from an empty database`
* **Symptom:** Warning message during `npx prisma migration plan`.
* **Cause:** Prisma does not yet have a baseline signature or state reference recorded for the target database.
* **Fix:** For a brand-new database, proceed with `npx prisma db migrate`. If connecting to a database that already has tables, run `npx prisma db init` or `npx prisma db sign` to baseline it first.

### 3. `P1001: Can't reach database server`
* **Symptom:** Connection times out when running `db migrate` or querying from the app.
* **Cause:** Incorrect host/port, paused Supabase project, or IPv4/IPv6 network mismatch.
* **Fix:**
  1. Check if your Supabase project is paused in the dashboard and restore it.
  2. If your network does not support IPv6, use Supabase's **Session Pooler** URL (IPv4 compatible, port `5432`) for `DIRECT_URL` instead of the direct `db.<ref>.supabase.co` host.

### 4. `prepared statement "s0" already exists`
* **Symptom:** Runtime query failures on `Transaction` or `CallbackLog` when deployed.
* **Cause:** Using Supabase's Transaction Pooler (port `6543`) without disabling Prisma prepared statements.
* **Fix:** Append `?pgbouncer=true` to `DATABASE_URL` on port `6543`, and keep `DIRECT_URL` on port `5432`.

### 5. `P2002: Unique constraint failed on the fields: (checkoutRequestId)` or `(mpesaReceiptNumber)`
* **Symptom:** Application throws a unique constraint error when saving an STK Push response or processing a Safaricom callback.
* **Cause:** Safaricom occasionally retries callback webhooks, or duplicate requests were submitted with the same `checkoutRequestId` / `mpesaReceiptNumber`.
* **Fix:** Always log the raw payload to `CallbackLog` first, and use `prisma.transaction.upsert()` or check `status !== 'COMPLETED'` before updating a `Transaction` record.
