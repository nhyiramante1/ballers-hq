/**
 * **The app's own web build names itself instead of a build number (owner, 2026-10-06).** It is
 * exported from the deployed tree at `/app` (web app phase 1), so it is always the newest client
 * the server knows; there is no installed binary to be behind. Without this, every web request
 * read as Build 19: the web app got legacy projections and a fresh account could not choose a role
 * ("This app version cannot change account mode"). It never claims a native build number.
 */
export const CLIENT_PLATFORM_HEADER = "X-Client-Platform";
export const WEB_CLIENT_PLATFORM = "web";

/** One numeric Build 20 boundary for every installed-client compatibility rule. */
export function supportsBuild20(request: Request): boolean {
  if (request.headers.get(CLIENT_PLATFORM_HEADER) === WEB_CLIENT_PLATFORM) return true;
  const value = request.headers.get("X-Client-Build");
  if (value === null) return false;
  const build = Number(value);
  return Number.isInteger(build) && build >= 20;
}

/**
 * **A capability the app's JavaScript declares, not a build number.** The platform picker ships as
 * a live update to build 20, and a live update keeps `X-Client-Build: 20` — while build 20's own
 * bundle labels every handle "Snapchat". So an Instagram or X handle is shown only to a bundle that
 * says it can name the platform; everyone else keeps the legacy Snapchat-only projection.
 */
export const CLIENT_CAPABILITIES_HEADER = "X-Client-Capabilities";
export const SOCIAL_PLATFORM_CAPABILITY = "social-platform";

export function supportsSocialPlatform(request: Request): boolean {
  const value = request.headers.get(CLIENT_CAPABILITIES_HEADER);
  return value !== null && value.split(",").some(item => item.trim() === SOCIAL_PLATFORM_CAPABILITY);
}
