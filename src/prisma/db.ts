import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d.js";
import contractJson from "./contract.json" with { type: "json" };
import { env } from "../config/env";

export const contract = contractFromJson<Contract>(contractJson);

function createPostgresClient() {
    if (!env.databaseUrl) {
        throw new Error("DATABASE_URL is required when DB_PROVIDER=postgres");
    }
    return postgres({
        contract,
        url: env.databaseUrl,
    });
}

type DbClient = ReturnType<typeof createPostgresClient>;

let client: DbClient | null = null;

/**
 * Lazy Postgres client — only connects when a Postgres repository runs.
 * Memory persistence never calls this, so your DATABASE_URL can stay unused in that mode.
 */
export function getDb(): DbClient {
    if (env.dbProvider !== "postgres") {
        throw new Error(
            `getDb() requires DB_PROVIDER=postgres (current: ${env.dbProvider})`
        );
    }
    if (!client) {
        client = createPostgresClient();
    }
    return client;
}
