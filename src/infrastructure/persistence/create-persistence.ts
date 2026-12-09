import type { CallbackLogRepository } from "../../ports/callback-log.repository.port";
import type { TransactionRepository } from "../../ports/transaction.repository.port";
import { MemoryCallbackLogRepository } from "./memory-callback-log.repository";
import { MemoryTransactionRepository } from "./memory-transaction.repository";
import { createMemoryStore } from "./memory-store";
import { PrismaCallbackLogRepository } from "./prisma-callback-log.repository";
import { PrismaTransactionRepository } from "./prisma-transaction.repository";

export type DbProvider = "postgres" | "memory";

export interface Persistence {
    provider: DbProvider;
    transactions: TransactionRepository;
    callbackLogs: CallbackLogRepository;
}

/**
 * Persistence strategy factory — use-cases never see which DB (if any) is used.
 * Default / production learning path: postgres (Prisma + DATABASE_URL).
 * memory: process-local maps (no Postgres required; data lost on restart).
 */
export function createPersistence(provider: DbProvider): Persistence {
    switch (provider) {
        case "postgres":
            return {
                provider,
                transactions: new PrismaTransactionRepository(),
                callbackLogs: new PrismaCallbackLogRepository(),
            };
        case "memory": {
            const store = createMemoryStore();
            return {
                provider,
                transactions: new MemoryTransactionRepository(store),
                callbackLogs: new MemoryCallbackLogRepository(store),
            };
        }
        default: {
            const _exhaustive: never = provider;
            throw new Error(`Unsupported DB_PROVIDER: ${String(_exhaustive)}`);
        }
    }
}
