import { assertCheckoutRequestId } from "../domain/checkout-request-id";
import { NotFoundError } from "../domain/errors";
import type { AuditLogger } from "../ports/audit.port";
import type { DarajaGateway } from "../ports/daraja.port";
import type { TransactionRepository } from "../ports/transaction.repository.port";

export class GetTransactionStatusUseCase {
    constructor(
        private readonly transactions: TransactionRepository,
        private readonly daraja: DarajaGateway,
        private readonly audit: AuditLogger
    ) {}

    async execute(rawCheckoutRequestId: string, reconcile: boolean) {
        const checkoutRequestId = assertCheckoutRequestId(rawCheckoutRequestId);

        const transaction =
            await this.transactions.findByCheckoutRequestId(checkoutRequestId);

        if (!transaction) {
            throw new NotFoundError("Transaction not found");
        }

        this.audit.record({
            type: "STATUS_READ",
            checkoutRequestId,
            status: transaction.status,
            reconciled: reconcile && transaction.status === "PENDING",
        });

        // OWASP: avoid automatic Daraja query on every poll (spike arrest / abuse).
        if (reconcile && transaction.status === "PENDING") {
            const darajaQuery =
                await this.daraja.queryStkPushStatus(checkoutRequestId);
            return { transaction, darajaQuery };
        }

        return { transaction, darajaQuery: undefined };
    }
}
