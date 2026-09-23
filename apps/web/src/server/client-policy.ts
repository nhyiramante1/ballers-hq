/**
 * **The two build thresholds, and the rule that they ship switched off — CV-181.**
 *
 * These are environment variables rather than code because raising either one locks people out of
 * the app, and that has to be a thing the owner does deliberately in Vercel — not something that
 * rides along with a deploy.
 *
 * ```
 * CLIENT_MINIMUM_BUILD       below this -> the client shows a blocking "Update required" screen
 * CLIENT_RECOMMENDED_BUILD   below this -> the client shows a dismissable nudge
 * unset                      -> 0       -> nothing happens
 * ```
 *
 * **The server never rejects a request by build.** Build 18 sends no header at all and is served
 * exactly as it is today; the gate is a screen the newer client draws on itself, which is the only
 * shape that can work when the old binary is the one that cannot be changed.
 */

export type ClientBuildPolicy = {
  minimumBuild: number;
  recommendedBuild: number;
  appStoreUrl: string | null;
};

/** Only a complete HTTPS destination may become the sole button on a blocking screen. */
export function readAppStoreUrl(raw: string | undefined): string | null {
  const candidate = raw?.trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * **Anything that is not a plain non-negative integer reads as unset, which reads as zero.**
 *
 * A gate that defaults to on locks real people out of a working app, so every way of getting this
 * wrong — missing, empty, a typo, a version string pasted in by mistake — has to land on "off".
 * `Number('')` is 0 and `Number(' 12 ')` is 12, but `Number('1e3')` is 1000 and `Number('-5')` is
 * -5, so the shape is checked before the value is taken.
 */
export function readBuildThreshold(raw: string | undefined): number {
  if (raw === undefined) return 0;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 0;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export function clientBuildPolicy(env: {
  CLIENT_MINIMUM_BUILD?: string;
  CLIENT_RECOMMENDED_BUILD?: string;
  APP_STORE_URL?: string;
}): ClientBuildPolicy {
  return {
    minimumBuild: readBuildThreshold(env.CLIENT_MINIMUM_BUILD),
    recommendedBuild: readBuildThreshold(env.CLIENT_RECOMMENDED_BUILD),
    appStoreUrl: readAppStoreUrl(env.APP_STORE_URL),
  };
}
