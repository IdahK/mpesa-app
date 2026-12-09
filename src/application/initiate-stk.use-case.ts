import { env } from "../config/env";
import { ValidationError } from "../domain/errors";
import type { AuditLogger } from "../ports/audit.port";
import type { DarajaGateway } from "../ports/daraja.port";
import type { TransactionRepository } from "../ports/transaction.repository.port";
import type { StkPushRequestInput } from "../types/mpesa.types";

export class InitiateStkUseCase {
    constructor(
        private readonly daraja: DarajaGateway,
        private readonly transactions: TransactionRepository,
        private readonly audit: AuditLogger
    ) {}

    async execute(input: StkPushRequestInput) {
        if (!Number.isInteger(input.amount) || input.amount < 1) {
            throw new ValidationError(
                "amount must be a whole number of at least 1 KES"
            );
        }
        if (input.amount > env.mpesa.maxAmountKes) {
            throw new ValidationError(
                `amount exceeds configured maximum of ${env.mpesa.maxAmountKes} KES`
            );
        }

        try {
            const gateway = await this.daraja.initiateStkPush(input);
            const transaction = await this.transactions.createPending({
                merchantRequestId: gateway.daraja.MerchantRequestID,
                checkoutRequestId: gateway.daraja.CheckoutRequestID,
                phoneNumber: gateway.phoneNumber,
                amount: gateway.amount,
                accountReference: gateway.accountReference,
            });

            this.audit.record({
                type: "STK_INITIATED",
                checkoutRequestId: transaction.checkoutRequestId,
                phoneNumber: transaction.phoneNumber,
                amount: transaction.amount,
            });

            return { transaction, daraja: gateway.daraja };
        } catch (error) {
            this.audit.record({
                type: "STK_FAILED",
                reason:
                    error instanceof Error ? error.message : "Unknown STK error",
            });
            throw error;
        }
    }
}
