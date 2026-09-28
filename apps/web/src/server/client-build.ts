/** One numeric Build 20 boundary for every installed-client compatibility rule. */
export function supportsBuild20(request: Request): boolean {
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
