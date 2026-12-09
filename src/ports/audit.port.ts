export type AuditEvent =
    | {
          type: "AUTH_FAILURE";
          path: string;
          ip?: string;
      }
    | {
          type: "AUTH_SUCCESS";
          path: string;
          ip?: string;
      }
    | {
          type: "STK_INITIATED";
          checkoutRequestId: string;
          phoneNumber: string;
          amount: number;
      }
    | {
          type: "STK_FAILED";
          reason: string;
      }
    | {
          type: "WEBHOOK_REJECTED";
          reason: string;
      }
    | {
          type: "WEBHOOK_ACCEPTED";
          checkoutRequestId?: string;
          status?: string;
          reason?: string;
      }
    | {
          type: "STATUS_READ";
          checkoutRequestId: string;
          status: string;
          reconciled: boolean;
      };

/** OWASP-friendly security/audit trail — never log secrets or raw PINs. */
export interface AuditLogger {
    record(event: AuditEvent): void;
}
