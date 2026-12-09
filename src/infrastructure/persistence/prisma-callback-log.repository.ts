import { getDb } from "../../prisma/db";
import type {
    CallbackLogRecord,
    CallbackLogRepository,
} from "../../ports/callback-log.repository.port";

export class PrismaCallbackLogRepository implements CallbackLogRepository {
    async create(input: {
        checkoutRequestId: string | null;
        payload: string;
    }): Promise<CallbackLogRecord> {
        const row = await getDb().orm.public.CallbackLog.create({
            checkoutRequestId: input.checkoutRequestId,
            payload: input.payload,
            processed: false,
        });
        return { id: row.id };
    }

    async markProcessed(id: string): Promise<void> {
        await getDb().orm.public.CallbackLog.whereUnique({ id }).update({
            processed: true,
        });
    }
}
