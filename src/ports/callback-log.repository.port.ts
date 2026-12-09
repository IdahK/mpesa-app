export interface CallbackLogRecord {
    id: string;
}

export interface CallbackLogRepository {
    create(input: {
        checkoutRequestId: string | null;
        payload: string;
    }): Promise<CallbackLogRecord>;
    markProcessed(id: string): Promise<void>;
}
