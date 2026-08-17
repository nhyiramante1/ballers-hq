/**
 * Normalising a Snapchat handle, in one place — CB-31.
 *
 * **This lived in `apps/web/src/server/match/guest.ts`, which mobile cannot import**, so a
 * client validating a handle validated something the server would then change. Codex New
 * found the consequence on both halves of CB-31 independently: `"@@"` is two characters, so a
 * client-side `min(2)` passes it, and the server normalises it to `""` and stores an empty
 * handle from a request that looked valid at every layer.
 *
 * That is the shape `acceptsMatchActions` and `countsAsConfirmed` were consolidated for — a
 * rule the server owns and the client re-implements — and CN-16 is on the board because the
 * second copy is never the last one.
 *
 * **The handle is also a join key, which raises the stakes above cosmetics.**
 * `claimShadowProfiles` matches `matchPlayers.guestSnap` against a verified handle, so two
 * normalisations that disagree by a single character mean a guest's history never attaches to
 * the account it belongs to — and nothing anywhere reports a mismatch.
 */

/**
 * Lower-cased, trimmed, and stripped of leading `@`.
 *
 * `toLocaleLowerCase("en-US")` rather than `toLowerCase()`, preserved from the original: the
 * locale-free version lower-cases dotted capital I to a dotless i under a Turkish locale, and
 * a handle that normalises differently depending on the device's language is a join key that
 * silently stops joining.
 *
 * `^@+` rather than `^@`, also preserved: people paste `@@name` more often than seems
 * plausible, and stripping one leaves a handle that is not the one they meant.
 */
export function normalizeSnapHandle(value: string): string {
  return value.trim().replace(/^@+/, "").toLocaleLowerCase("en-US");
}
