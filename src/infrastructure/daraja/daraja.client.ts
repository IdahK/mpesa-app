import { env } from "../../config/env";
import { normalizeKenyanPhone } from "../../domain/phone";
import { formatNairobiTimestamp } from "../../domain/timestamp";
import type { DarajaGateway, StkPushGatewayResult } from "../../ports/daraja.port";
import type {
    DarajaOAuthResponse,
    DarajaStkSyncResponse,
    StkPushRequestInput,
} from "../../types/mpesa.types";

type StkCredentials = {
    shortCode: string;
    timestamp: string;
    password: string;
};

/**
 * Daraja HTTP adapter (DIP: app depends on DarajaGateway, not fetch details).
 */
export class DarajaHttpClient implements DarajaGateway {
    private cachedToken: { token: string; expiresAt: number } | null = null;

    constructor(
        private readonly baseUrl: string = env.mpesa.baseUrl,
        private readonly config = env.mpesa
    ) {}

    async getAccessToken(): Promise<string> {
        if (this.cachedToken && Date.now() < this.cachedToken.expiresAt) {
            return this.cachedToken.token;
        }

        const basicAuth = Buffer.from(
            `${this.config.consumerKey}:${this.config.consumerSecret}`
        ).toString("base64");

        const response = await fetch(
            `${this.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
            {
                method: "GET",
                headers: { Authorization: `Basic ${basicAuth}` },
            }
        );

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(
                `Daraja OAuth failed (${response.status}): ${errText}`
            );
        }

        const data = (await response.json()) as DarajaOAuthResponse;
        const expiresInSeconds = Number(data.expires_in) || 3599;

        this.cachedToken = {
            token: data.access_token,
            expiresAt: Date.now() + (expiresInSeconds - 60) * 1000,
        };

        return this.cachedToken.token;
    }

    async initiateStkPush(
        input: StkPushRequestInput
    ): Promise<StkPushGatewayResult> {
        const token = await this.getAccessToken();
        const phoneNumber = normalizeKenyanPhone(input.phoneNumber);
        const { shortCode, timestamp, password } = this.stkCredentials();
        const amount = input.amount;
        const accountReference = input.accountReference.trim();

        const requestBody = {
            BusinessShortCode: Number(shortCode),
            Password: password,
            Timestamp: timestamp,
            TransactionType: this.config.transactionType,
            Amount: amount,
            PartyA: phoneNumber,
            PartyB: Number(shortCode),
            PhoneNumber: phoneNumber,
            CallBackURL: this.config.callbackUrl,
            AccountReference: accountReference.slice(0, 12),
            TransactionDesc: (input.transactionDesc || "Payment")
                .trim()
                .slice(0, 13),
        };

        const response = await fetch(
            `${this.baseUrl}/mpesa/stkpush/v1/processrequest`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(requestBody),
            }
        );

        const daraja = (await response.json()) as DarajaStkSyncResponse;

        if (!response.ok || daraja.ResponseCode !== "0") {
            throw new Error(
                daraja.errorMessage ||
                    daraja.ResponseDescription ||
                    "Daraja STK Push request failed"
            );
        }

        return { daraja, phoneNumber, amount, accountReference };
    }

    async queryStkPushStatus(checkoutRequestId: string): Promise<unknown> {
        const token = await this.getAccessToken();
        const { shortCode, timestamp, password } = this.stkCredentials();

        const response = await fetch(
            `${this.baseUrl}/mpesa/stkpushquery/v1/query`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    BusinessShortCode: Number(shortCode),
                    Password: password,
                    Timestamp: timestamp,
                    CheckoutRequestID: checkoutRequestId,
                }),
            }
        );

        return response.json();
    }

    private stkCredentials(): StkCredentials {
        const shortCode = this.config.shortCode;
        const passkey = this.config.passkey;
        const timestamp = formatNairobiTimestamp();
        const password = Buffer.from(
            `${shortCode}${passkey}${timestamp}`
        ).toString("base64");
        return { shortCode, timestamp, password };
    }
}
