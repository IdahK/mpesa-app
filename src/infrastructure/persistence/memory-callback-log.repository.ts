import { randomUUID } from "node:crypto";
import type {
    CallbackLogRecord,
    CallbackLogRepository,
} from "../../ports/callback-log.repository.port";
import type { MemoryStore } from "./memory-store";

export class MemoryCallbackLogRepository implements CallbackLogRepository {
    constructor(private readonly store: MemoryStore) {}

    async create(input: {
        checkoutRequestId: string | null;
        payload: string;
    }): Promise<CallbackLogRecord> {
        const id = randomUUID();
        this.store.callbackLogs.set(id, {
            id,
            checkoutRequestId: input.checkoutRequestId,
            payload: input.payload,
            processed: false,
        });
        return { id };
    }

    async markProcessed(id: string): Promise<void> {
        const log = this.store.callbackLogs.get(id);
        if (log) {
            log.processed = true;
        }
    }
}
