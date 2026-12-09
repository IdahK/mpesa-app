import "dotenv/config";

function required(name: string): string {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
}

function optional(name: string, fallback: string): string {
    const value = process.env[name]?.trim();
    return value && value.length > 0 ? value : fallback;
}

const mpesaEnv = optional("MPESA_ENV", "sandbox");
if (mpesaEnv !== "sandbox" && mpesaEnv !== "production") {
    throw new Error('MPESA_ENV must be "sandbox" or "production"');
}

const dbProviderRaw = optional("DB_PROVIDER", "postgres").toLowerCase();
if (dbProviderRaw !== "postgres" && dbProviderRaw !== "memory") {
    throw new Error('DB_PROVIDER must be "postgres" or "memory"');
}
const dbProvider = dbProviderRaw as "postgres" | "memory";

/** Required for postgres; kept optional for memory so your .env Postgres values can stay. */
const databaseUrl =
    dbProvider === "postgres"
        ? required("DATABASE_URL")
        : optional("DATABASE_URL", "");

export const env = {
    nodeEnv: optional("NODE_ENV", "development"),
    port: Number(optional("PORT", "3000")),
    /** Active persistence strategy: postgres (Prisma) or memory (no DB). */
    dbProvider,
    /** Postgres connection string — used when dbProvider is postgres. */
    databaseUrl,
    appApiKey: required("APP_API_KEY"),
    mpesaWebhookSecret: required("MPESA_WEBHOOK_SECRET"),
    mpesa: {
        env: mpesaEnv as "sandbox" | "production",
        consumerKey: required("MPESA_CONSUMER_KEY"),
        consumerSecret: required("MPESA_CONSUMER_SECRET"),
        shortCode: required("MPESA_SHORTCODE"),
        passkey: required("MPESA_PASSKEY"),
        callbackUrl: required("MPESA_CALLBACK_URL"),
        transactionType: optional(
            "MPESA_TRANSACTION_TYPE",
            "CustomerPayBillOnline"
        ),
        baseUrl:
            mpesaEnv === "production"
                ? "https://api.safaricom.co.ke"
                : "https://sandbox.safaricom.co.ke",
        maxAmountKes: Number(optional("MPESA_MAX_AMOUNT", "70000")),
    },
    corsOrigin: optional("CORS_ORIGIN", "*"),
} as const;

if (!Number.isFinite(env.port) || env.port < 1) {
    throw new Error("PORT must be a positive number");
}

if (!Number.isFinite(env.mpesa.maxAmountKes) || env.mpesa.maxAmountKes < 1) {
    throw new Error("MPESA_MAX_AMOUNT must be a positive number");
}
