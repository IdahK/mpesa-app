import { ValidationError } from "./errors";

/** Daraja CheckoutRequestID shape used in sandbox/production STK responses. */
const CHECKOUT_REQUEST_ID =
    /^ws_CO_[A-Za-z0-9]+$/;

export function assertCheckoutRequestId(value: string): string {
    const id = value.trim();
    if (!CHECKOUT_REQUEST_ID.test(id)) {
        throw new ValidationError("Invalid checkoutRequestId format");
    }
    return id;
}
