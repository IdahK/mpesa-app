/**
 * @deprecated Concrete Daraja + DB logic lives under:
 * - infrastructure/daraja/daraja.client.ts
 * - application/*use-case.ts
 * - infrastructure/persistence/*
 *
 * Kept as a thin re-export surface for domain helpers during transition.
 */
export { normalizeKenyanPhone } from "../domain/phone";
export { formatNairobiTimestamp } from "../domain/timestamp";
