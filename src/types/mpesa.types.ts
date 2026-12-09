export interface StkPushRequestInput {
    phoneNumber: string;
    amount: number;
    accountReference: string;
    transactionDesc?: string;
}

export interface DarajaOAuthResponse {
    access_token: string;
    expires_in: number | string;
}

export interface DarajaStkSyncResponse {
    MerchantRequestID: string;
    CheckoutRequestID: string;
    ResponseCode: string;
    ResponseDescription: string;
    CustomerMessage: string;
    requestId?: string;
    errorCode?: string;
    errorMessage?: string;
}

export interface CallbackMetadataItem {
    Name:
        | "Amount"
        | "MpesaReceiptNumber"
        | "Balance"
        | "TransactionDate"
        | "PhoneNumber"
        | string;
    Value?: string | number;
}

export interface DarajaStkCallbackPayload {
    Body: {
        stkCallback: {
            MerchantRequestID: string;
            CheckoutRequestID: string;
            ResultCode: number;
            ResultDesc: string;
            CallbackMetadata?: {
                Item: CallbackMetadataItem[];
            };
        };
    };
}