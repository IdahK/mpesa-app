import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { AppError } from "../domain/errors";

export function errorHandler(
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    console.error("[Server Error]:", err);

    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            success: false,
            message: err.message,
            code: err.code,
        });
        return;
    }

    const isDev = env.nodeEnv === "development";

    res.status(500).json({
        success: false,
        message: isDev
            ? err.message || "Internal server error"
            : "Internal server error",
    });
}
