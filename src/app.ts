import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createPaymentRoutes } from "./routes/payment.routes";
import { errorHandler } from "./middlewares/error.middleware";
import { env } from "./config/env";
import type { AppContainer } from "./composition/container";

export function createApp(container: AppContainer) {
    const app = express();

    app.disable("x-powered-by");
    app.use(helmet());
    app.use(
        cors({
            origin: env.corsOrigin === "*" ? true : env.corsOrigin,
        })
    );
    app.use(express.json({ limit: "100kb" }));

    const generalLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 200,
        standardHeaders: true,
        legacyHeaders: false,
    });

    const stkLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            message: "Too many STK Push requests, try again later",
        },
    });

    app.use(generalLimiter);

    app.get("/health", (_req, res) => {
        res.status(200).json({ status: "ok" });
    });

    app.use("/api/payments/stkpush", stkLimiter);
    app.use(
        "/api/payments",
        createPaymentRoutes(container.mpesaController, container.audit)
    );

    app.use(errorHandler);

    return app;
}
