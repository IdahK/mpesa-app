import type { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "node:crypto";
import { env } from "../config/env";
import type { AuditLogger } from "../ports/audit.port";

function safeEqual(a: string, b: string): boolean {
    const left = Buffer.from(a);
    const right = Buffer.from(b);
    if (left.length !== right.length) {
        return false;
    }
    return timingSafeEqual(left, right);
}

/** Unguessable callback path segment — Daraja STK callbacks are not signed. */
export function createRequireWebhookSecret(audit: AuditLogger) {
    return function requireWebhookSecret(
        req: Request,
        res: Response,
        next: NextFunction
    ): void {
        const raw = req.params.webhookSecret;
        const provided = Array.isArray(raw) ? raw[0] : raw;

        if (!provided || !safeEqual(provided, env.mpesaWebhookSecret)) {
            audit.record({
                type: "WEBHOOK_REJECTED",
                reason: "Invalid webhook secret",
            });
            res.status(401).json({
                ResultCode: 1,
                ResultDesc: "Unauthorized",
            });
            return;
        }

        next();
    };
}
