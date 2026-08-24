/**
 * Whether to draw the founding-member badge — CV-110.
 *
 * **The client never learns the cutoff date, and that is the whole design.** The owner asked for a
 * value they could change later. Where it lives decides what "later" costs:
 *
 * ```
 * shared config constant   baked into the binary — a new build, App Review, and a release
 * EXPO_PUBLIC_* env var    same trap: inlined at build time, so also a release
 * server sends a boolean   a Vercel env change and a redeploy. Minutes, no binary
 * ```
 *
 * So the server compares `profiles.created_at` against its own configured cutoff and sends
 * `isFoundingMember`. Moving the date after release is then an ordinary server setting, beside
 * `CHECKIN_GEOFENCE_BYPASS`, rather than a reason to ship an app update.
 *
 * **This function exists rather than reading the flag inline** so the rule has one home and a
 * test. It is deliberately narrow: presence and truth, nothing derived. A client that started
 * computing eligibility from a date would be re-deriving the decision the server already made,
 * which is CV-64's duplicate-rule shape and how two answers to one question get shipped.
 */
export function showsFoundingBadge(
  player: { isFoundingMember?: boolean | null } | null | undefined,
): boolean {
  return player?.isFoundingMember === true;
}
