export type TransactionStatus = "PENDING" | "COMPLETED" | "FAILED";

export interface TransactionRecord {
    id: string;
    phoneNumber: string;
    amount: number;
    accountReference: string;
    merchantRequestId: string;
    checkoutRequestId: string;
    status: string;
    mpesaReceiptNumber: string | null;
    resultCode: number | null;
    resultDesc: string | null;
    transactionDate: string | null;
    createdAt: unknown;
    updatedAt: unknown;
}

export interface CreatePendingTransactionInput {
    merchantRequestId: string;
    checkoutRequestId: string;
    phoneNumber: string;
    amount: number;
    accountReference: string;
}

export interface CompleteTransactionInput {
    checkoutRequestId: string;
    status: "COMPLETED" | "FAILED";
    resultCode: number;
    resultDesc: string;
    mpesaReceiptNumber: string | null;
    transactionDate: string | null;
    rawCallback: string;
}

export interface TransactionRepository {
    createPending(input: CreatePendingTransactionInput): Promise<TransactionRecord>;
    findByCheckoutRequestId(
        checkoutRequestId: string
    ): Promise<TransactionRecord | null>;
    completeIfPending(input: CompleteTransactionInput): Promise<void>;
    /** Atomic PENDING→final update + mark callback log processed. */
    completeIfPendingWithCallbackLog(
        input: CompleteTransactionInput,
        callbackLogId: string
    ): Promise<void>;
}
