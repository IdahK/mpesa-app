import type { Request, Response, NextFunction } from "express";
import type { InitiateStkUseCase } from "../application/initiate-stk.use-case";
import type { ProcessStkCallbackUseCase } from "../application/process-callback.use-case";
import type { GetTransactionStatusUseCase } from "../application/get-transaction-status.use-case";
import type { TestDarajaAuthUseCase } from "../application/test-daraja-auth.use-case";
import type { AuditLogger } from "../ports/audit.port";
import type { TransactionRecord } from "../ports/transaction.repository.port";

export type MpesaControllerDeps = {
    initiateStk: InitiateStkUseCase;
    processCallback: ProcessStkCallbackUseCase;
    getStatus: GetTransactionStatusUseCase;
    testAuth: TestDarajaAuthUseCase;
    audit: AuditLogger;
};

function publicTransactionView(transaction: TransactionRecord) {
    return {
        id: transaction.id,
        phoneNumber: transaction.phoneNumber,
        amount: transaction.amount,
        accountReference: transaction.accountReference,
        merchantRequestId: transaction.merchantRequestId,
        checkoutRequestId: transaction.checkoutRequestId,
        status: transaction.status,
        mpesaReceiptNumber: transaction.mpesaReceiptNumber,
        resultCode: transaction.resultCode,
        resultDesc: transaction.resultDesc,
        transactionDate: transaction.transactionDate,
        createdAt: transaction.createdAt,
        updatedAt: transaction.updatedAt,
    };
}

/** Factory keeps controllers free of concrete infrastructure (DIP). */
export function createMpesaController(deps: MpesaControllerDeps) {
    async function testDarajaAuth(
        _req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> {
        try {
            await deps.testAuth.execute();
            res.status(200).json({
                success: true,
                message: "Daraja OAuth OK",
            });
        } catch (error) {
            next(error);
        }
    }

    async function triggerStkPush(
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> {
        try {
            const { phoneNumber, amount, accountReference, transactionDesc } =
                req.body;

            const result = await deps.initiateStk.execute({
                phoneNumber,
                amount: Number(amount),
                accountReference,
                transactionDesc,
            });

            res.status(200).json({
                success: true,
                message: result.daraja.CustomerMessage,
                data: {
                    transactionId: result.transaction.id,
                    checkoutRequestId: result.transaction.checkoutRequestId,
                    merchantRequestId: result.transaction.merchantRequestId,
                    status: result.transaction.status,
                },
            });
        } catch (error) {
            next(error);
        }
    }

    async function darajaWebhookHandler(
        req: Request,
        res: Response
    ): Promise<void> {
        try {
            await deps.processCallback.execute(req.body);
        } catch (error) {
            console.error("[Daraja Webhook Processing Error]:", error);
            deps.audit.record({
                type: "WEBHOOK_REJECTED",
                reason: "Processing exception",
            });
        }

        res.status(200).json({
            ResultCode: 0,
            ResultDesc: "Accepted",
        });
    }

    async function getTransactionStatus(
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> {
        try {
            const rawId = req.params.checkoutRequestId;
            const checkoutRequestId = Array.isArray(rawId) ? rawId[0] : rawId;

            if (!checkoutRequestId) {
                res.status(400).json({
                    success: false,
                    message: "checkoutRequestId parameter is required",
                });
                return;
            }

            const reconcile =
                String(req.query.reconcile ?? "").toLowerCase() === "true";

            const result = await deps.getStatus.execute(
                checkoutRequestId,
                reconcile
            );

            const payload: Record<string, unknown> = {
                success: true,
                data: publicTransactionView(result.transaction),
            };

            if (result.darajaQuery !== undefined) {
                payload.darajaQuery = result.darajaQuery;
            }

            res.status(200).json(payload);
        } catch (error) {
            next(error);
        }
    }

    return {
        testDarajaAuth,
        triggerStkPush,
        darajaWebhookHandler,
        getTransactionStatus,
    };
}

export type MpesaController = ReturnType<typeof createMpesaController>;
