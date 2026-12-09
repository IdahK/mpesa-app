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

/** Protects client payment routes with X-API-Key (OWASP API1/API2 baseline). */
export function createRequireApiKey(audit: AuditLogger) {
    return function requireApiKey(
        req: Request,
        res: Response,
        next: NextFunction
    ): void {
        const provided = req.header("x-api-key") ?? "";
        const ip = req.ip;

        if (!provided || !safeEqual(provided, env.appApiKey)) {
            audit.record({
                type: "AUTH_FAILURE",
                path: req.originalUrl,
                ...(ip !== undefined ? { ip } : {}),
            });
            res.status(401).json({
                success: false,
                message: "Unauthorized",
            });
            return;
        }

        next();
    };
}
