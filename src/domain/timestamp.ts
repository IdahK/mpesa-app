/** Format YYYYMMDDHHmmss in Africa/Nairobi (EAT) for Daraja Password. */
export function formatNairobiTimestamp(date = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Nairobi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        hourCycle: "h23",
    }).formatToParts(date);

    const get = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find((part) => part.type === type)?.value ?? "";

    return `${get("year")}${get("month")}${get("day")}${get("hour")}${get("minute")}${get("second")}`;
}
