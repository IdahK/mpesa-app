import { Router } from "express";
import type { MpesaController } from "../controllers/mpesa.controller";
import { createRequireApiKey } from "../middlewares/apiKey.middleware";
import { createRequireWebhookSecret } from "../middlewares/webhookSecret.middleware";
import { validateStkPushRequest } from "../middlewares/validatePayment.middleware";
import type { AuditLogger } from "../ports/audit.port";

export function createPaymentRoutes(
    controller: MpesaController,
    audit: AuditLogger
) {
    const router = Router();
    const requireApiKey = createRequireApiKey(audit);
    const requireWebhookSecret = createRequireWebhookSecret(audit);

    router.get("/auth-test", requireApiKey, controller.testDarajaAuth);
    router.post(
        "/stkpush",
        requireApiKey,
        validateStkPushRequest,
        controller.triggerStkPush
    );
    router.post(
        "/webhook/:webhookSecret",
        requireWebhookSecret,
        controller.darajaWebhookHandler
    );
    router.get(
        "/status/:checkoutRequestId",
        requireApiKey,
        controller.getTransactionStatus
    );

    return router;
}
