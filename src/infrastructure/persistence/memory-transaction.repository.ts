import { randomUUID } from "node:crypto";
import type {
    CompleteTransactionInput,
    CreatePendingTransactionInput,
    TransactionRecord,
    TransactionRepository,
} from "../../ports/transaction.repository.port";
import type { MemoryStore } from "./memory-store";

export class MemoryTransactionRepository implements TransactionRepository {
    constructor(private readonly store: MemoryStore) {}

    async createPending(
        input: CreatePendingTransactionInput
    ): Promise<TransactionRecord> {
        const now = new Date();
        const row: TransactionRecord = {
            id: randomUUID(),
            phoneNumber: input.phoneNumber,
            amount: input.amount,
            accountReference: input.accountReference,
            merchantRequestId: input.merchantRequestId,
            checkoutRequestId: input.checkoutRequestId,
            status: "PENDING",
            mpesaReceiptNumber: null,
            resultCode: null,
            resultDesc: null,
            transactionDate: null,
            createdAt: now,
            updatedAt: now,
        };
        this.store.transactions.set(row.id, row);
        this.store.byCheckoutRequestId.set(row.checkoutRequestId, row.id);
        return { ...row };
    }

    async findByCheckoutRequestId(
        checkoutRequestId: string
    ): Promise<TransactionRecord | null> {
        const id = this.store.byCheckoutRequestId.get(checkoutRequestId);
        if (!id) return null;
        const row = this.store.transactions.get(id);
        return row ? { ...row } : null;
    }

    async completeIfPending(input: CompleteTransactionInput): Promise<void> {
        this.applyComplete(input);
    }

    async completeIfPendingWithCallbackLog(
        input: CompleteTransactionInput,
        callbackLogId: string
    ): Promise<void> {
        this.applyComplete(input);
        const log = this.store.callbackLogs.get(callbackLogId);
        if (log) {
            log.processed = true;
        }
    }

    private applyComplete(input: CompleteTransactionInput): void {
        const id = this.store.byCheckoutRequestId.get(input.checkoutRequestId);
        if (!id) return;
        const row = this.store.transactions.get(id);
        if (!row || row.status !== "PENDING") return;

        row.status = input.status;
        row.resultCode = input.resultCode;
        row.resultDesc = input.resultDesc;
        row.mpesaReceiptNumber = input.mpesaReceiptNumber;
        row.transactionDate = input.transactionDate;
        row.updatedAt = new Date();
    }
}
