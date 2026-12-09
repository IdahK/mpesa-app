import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";

export function validateStkPushRequest(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const { phoneNumber, amount, accountReference } = req.body ?? {};

    if (!phoneNumber || typeof phoneNumber !== "string") {
        res.status(400).json({
            success: false,
            message:
                "phoneNumber is required and must be a string (e.g. 0712345678)",
        });
        return;
    }

    if (amount === undefined || amount === null || amount === "") {
        res.status(400).json({
            success: false,
            message: "amount is required and must be a whole number of KES",
        });
        return;
    }

    const numericAmount = Number(amount);
    if (
        !Number.isInteger(numericAmount) ||
        numericAmount < 1 ||
        numericAmount > env.mpesa.maxAmountKes
    ) {
        res.status(400).json({
            success: false,
            message: `amount must be a whole number between 1 and ${env.mpesa.maxAmountKes} KES`,
        });
        return;
    }

    if (
        !accountReference ||
        typeof accountReference !== "string" ||
        !accountReference.trim()
    ) {
        res.status(400).json({
            success: false,
            message: "accountReference is required",
        });
        return;
    }

    req.body.amount = numericAmount;
    req.body.accountReference = accountReference.trim();

    next();
}
