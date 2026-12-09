import type { AuditEvent, AuditLogger } from "../../ports/audit.port";

function redactPhone(phone: string): string {
    if (phone.length < 6) return "***";
    return `${phone.slice(0, 5)}****${phone.slice(-2)}`;
}

/** Structured stdout audit events (no secrets / full PANs). */
export class ConsoleAuditLogger implements AuditLogger {
    record(event: AuditEvent): void {
        const base = {
            ts: new Date().toISOString(),
            ...event,
        };

        if (event.type === "STK_INITIATED") {
            console.info("[audit]", {
                ...base,
                phoneNumber: redactPhone(event.phoneNumber),
            });
            return;
        }

        console.info("[audit]", base);
    }
}
