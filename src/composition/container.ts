import { GetTransactionStatusUseCase } from "../application/get-transaction-status.use-case";
import { InitiateStkUseCase } from "../application/initiate-stk.use-case";
import { ProcessStkCallbackUseCase } from "../application/process-callback.use-case";
import { TestDarajaAuthUseCase } from "../application/test-daraja-auth.use-case";
import { env } from "../config/env";
import { DarajaHttpClient } from "../infrastructure/daraja/daraja.client";
import { createPersistence } from "../infrastructure/persistence/create-persistence";
import { ConsoleAuditLogger } from "../infrastructure/security/console-audit.logger";
import { createMpesaController } from "../controllers/mpesa.controller";

/** Composition root — wires concrete adapters to use-cases (DIP). */
export function createContainer() {
    const audit = new ConsoleAuditLogger();
    const daraja = new DarajaHttpClient();
    const persistence = createPersistence(env.dbProvider);

    const initiateStk = new InitiateStkUseCase(
        daraja,
        persistence.transactions,
        audit
    );
    const processCallback = new ProcessStkCallbackUseCase(
        persistence.transactions,
        persistence.callbackLogs,
        audit
    );
    const getStatus = new GetTransactionStatusUseCase(
        persistence.transactions,
        daraja,
        audit
    );
    const testAuth = new TestDarajaAuthUseCase(daraja);

    const mpesaController = createMpesaController({
        initiateStk,
        processCallback,
        getStatus,
        testAuth,
        audit,
    });

    return {
        audit,
        persistence,
        mpesaController,
    };
}

export type AppContainer = ReturnType<typeof createContainer>;
