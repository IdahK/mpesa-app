import type { AuditLogger } from "../ports/audit.port";
import type { CallbackLogRepository } from "../ports/callback-log.repository.port";
import type { TransactionRepository } from "../ports/transaction.repository.port";
import type { DarajaStkCallbackPayload } from "../types/mpesa.types";

export class ProcessStkCallbackUseCase {
    constructor(
        private readonly transactions: TransactionRepository,
        private readonly callbackLogs: CallbackLogRepository,
        private readonly audit: AuditLogger
    ) {}

    async execute(rawPayload: DarajaStkCallbackPayload) {
        const stkCallback = rawPayload?.Body?.stkCallback;
        const checkoutRequestId = stkCallback?.CheckoutRequestID;

        const callbackLog = await this.callbackLogs.create({
            checkoutRequestId: checkoutRequestId ?? null,
            payload: JSON.stringify(rawPayload),
        });

        if (!stkCallback || !checkoutRequestId) {
            this.audit.record({
                type: "WEBHOOK_REJECTED",
                reason: "Invalid callback structure",
            });
            return { processed: false, reason: "Invalid callback structure" };
        }

        const existingTx =
            await this.transactions.findByCheckoutRequestId(checkoutRequestId);

        if (!existingTx) {
            this.audit.record({
                type: "WEBHOOK_REJECTED",
                reason: "Transaction record not found",
            });
            return { processed: false, reason: "Transaction record not found" };
        }

        if (
            existingTx.status === "COMPLETED" ||
            existingTx.status === "FAILED"
        ) {
            await this.callbackLogs.markProcessed(callbackLog.id);
            this.audit.record({
                type: "WEBHOOK_ACCEPTED",
                checkoutRequestId,
                reason: "Already processed",
            });
            return { processed: true, reason: "Already processed" };
        }

        const resultCode = Number(stkCallback.ResultCode);
        const resultDesc = String(stkCallback.ResultDesc || "");

        let mpesaReceiptNumber: string | null = null;
        let transactionDate: string | null = null;

        if (
            resultCode === 0 &&
            Array.isArray(stkCallback.CallbackMetadata?.Item)
        ) {
            const items = stkCallback.CallbackMetadata.Item;
            const receiptItem = items.find(
                (i) => i.Name === "MpesaReceiptNumber"
            )?.Value;
            const dateItem = items.find(
                (i) => i.Name === "TransactionDate"
            )?.Value;

            mpesaReceiptNumber =
                receiptItem !== undefined ? String(receiptItem) : null;
            transactionDate =
                dateItem !== undefined ? String(dateItem) : null;
        }

        const nextStatus = resultCode === 0 ? "COMPLETED" : "FAILED";

        await this.transactions.completeIfPendingWithCallbackLog(
            {
                checkoutRequestId,
                status: nextStatus,
                resultCode,
                resultDesc,
                mpesaReceiptNumber,
                transactionDate,
                rawCallback: JSON.stringify(rawPayload),
            },
            callbackLog.id
        );

        this.audit.record({
            type: "WEBHOOK_ACCEPTED",
            checkoutRequestId,
            status: nextStatus,
        });

        return { processed: true, status: nextStatus };
    }
}
