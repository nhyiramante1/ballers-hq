/**
 * The official contact address on the support and privacy pages (owner, Thu 2026-10-15 08:10).
 *
 * Web-only on purpose. `packages/shared/src/config.ts` is read by the mobile app config, so it is
 * part of the iOS runtime fingerprint: changing a constant there moves the runtime and stops live
 * updates reaching build 20. Its old `SUPPORT_EMAIL` stays untouched until the next native build.
 */
export const SUPPORT_EMAIL = "nhyiramante1@gmail.com";
