import { getDb } from "../../prisma/db";
import type {
    CompleteTransactionInput,
    CreatePendingTransactionInput,
    TransactionRecord,
    TransactionRepository,
} from "../../ports/transaction.repository.port";

function mapRow(row: {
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
}): TransactionRecord {
    return {
        id: row.id,
        phoneNumber: row.phoneNumber,
        amount: row.amount,
        accountReference: row.accountReference,
        merchantRequestId: row.merchantRequestId,
        checkoutRequestId: row.checkoutRequestId,
        status: row.status,
        mpesaReceiptNumber: row.mpesaReceiptNumber,
        resultCode: row.resultCode,
        resultDesc: row.resultDesc,
        transactionDate: row.transactionDate,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}

export class PrismaTransactionRepository implements TransactionRepository {
    async createPending(
        input: CreatePendingTransactionInput
    ): Promise<TransactionRecord> {
        const row = await getDb().orm.public.Transaction.create({
            merchantRequestId: input.merchantRequestId,
            checkoutRequestId: input.checkoutRequestId,
            phoneNumber: input.phoneNumber,
            amount: input.amount,
            accountReference: input.accountReference,
            status: "PENDING",
        });
        return mapRow(row);
    }

    async findByCheckoutRequestId(
        checkoutRequestId: string
    ): Promise<TransactionRecord | null> {
        const row = await getDb()
            .orm.public.Transaction.whereUnique({
                checkoutRequestId,
            })
            .first();
        return row ? mapRow(row) : null;
    }

    async completeIfPending(input: CompleteTransactionInput): Promise<void> {
        await getDb()
            .orm.public.Transaction.where({
                checkoutRequestId: input.checkoutRequestId,
            })
            .where({ status: "PENDING" })
            .updateAll({
                status: input.status,
                resultCode: input.resultCode,
                resultDesc: input.resultDesc,
                mpesaReceiptNumber: input.mpesaReceiptNumber,
                transactionDate: input.transactionDate,
                rawCallback: input.rawCallback,
            });
    }

    async completeIfPendingWithCallbackLog(
        input: CompleteTransactionInput,
        callbackLogId: string
    ): Promise<void> {
        await getDb().transaction(async (tx) => {
            await tx.orm.public.Transaction.where({
                checkoutRequestId: input.checkoutRequestId,
            })
                .where({ status: "PENDING" })
                .updateAll({
                    status: input.status,
                    resultCode: input.resultCode,
                    resultDesc: input.resultDesc,
                    mpesaReceiptNumber: input.mpesaReceiptNumber,
                    transactionDate: input.transactionDate,
                    rawCallback: input.rawCallback,
                });

            await tx.orm.public.CallbackLog.whereUnique({
                id: callbackLogId,
            }).update({
                processed: true,
            });
        });
    }
}
