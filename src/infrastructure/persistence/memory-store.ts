import type { TransactionRecord } from "../../ports/transaction.repository.port";

export interface MemoryCallbackLog {
    id: string;
    checkoutRequestId: string | null;
    payload: string;
    processed: boolean;
}

/** Shared process-local store for in-memory persistence adapters. */
export class MemoryStore {
    readonly transactions = new Map<string, TransactionRecord>();
    /** checkoutRequestId → transaction id */
    readonly byCheckoutRequestId = new Map<string, string>();
    readonly callbackLogs = new Map<string, MemoryCallbackLog>();
}

export function createMemoryStore(): MemoryStore {
    return new MemoryStore();
}
