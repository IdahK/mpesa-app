import type {
    DarajaStkSyncResponse,
    StkPushRequestInput,
} from "../types/mpesa.types";

export interface StkPushGatewayResult {
    daraja: DarajaStkSyncResponse;
    phoneNumber: string;
    amount: number;
    accountReference: string;
}

/** Outbound payment gateway (Daraja). Invert dependency away from Express/Prisma. */
export interface DarajaGateway {
    getAccessToken(): Promise<string>;
    initiateStkPush(input: StkPushRequestInput): Promise<StkPushGatewayResult>;
    queryStkPushStatus(checkoutRequestId: string): Promise<unknown>;
}
