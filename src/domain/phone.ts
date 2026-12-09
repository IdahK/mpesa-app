/** Normalize Kenyan MSISDNs to 2547XXXXXXXX / 2541XXXXXXXX (Daraja format). */
export function normalizeKenyanPhone(phone: string): string {
    const digits = phone.replace(/\D/g, "");

    if (digits.startsWith("254") && digits.length === 12) return digits;
    if (digits.startsWith("0") && digits.length === 10) {
        return `254${digits.slice(1)}`;
    }
    if (
        (digits.startsWith("7") || digits.startsWith("1")) &&
        digits.length === 9
    ) {
        return `254${digits}`;
    }

    throw new Error(
        "Invalid Kenyan phone number format. Use 07XXXXXXXX, 01XXXXXXXX, or 254XXXXXXXXX"
    );
}
