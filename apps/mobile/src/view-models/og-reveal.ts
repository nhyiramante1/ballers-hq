/**
 * Whether to pop the founding-member reveal, and what to remember once shown — new brief,
 * 2026-08-24, owner-directed.
 *
 * **The badge itself is CV-110's** (`showsFoundingBadge`, `player-badge.tsx`) — this is a
 * separate rule laid on top: *"the OG badge would not be rendered until after [a completed
 * check-in]."* So a founding member's badge stays invisible, everywhere, until they have
 * checked into a match at least once — at which point a one-time popup announces it and
 * points them at their profile.
 *
 * **Why this cannot be derived from `matchesPlayed`.** That counter advances when a match
 * *settles*, not when someone checks in (`apps/web/src/server/player/service.ts`) — so a
 * client-side "just went from 0 to 1" check would stay false through the entire match the
 * reveal is supposed to fire for. The reveal needs its own signal.
 *
 * **The chosen signal is a server timestamp, not a client guess.** `ogBadgeRevealedAt` is
 * proposed as a nullable field beside `isFoundingMember` (see the CV-110 frozen-file
 * request this rides alongside): the server sets it once, the first time a founding
 * member's check-in succeeds, and it never moves again. That makes the reveal correct
 * across devices and reinstalls — a client-only flag would re-fire the popup on a second
 * phone, or worse, could be read as "never shown" after a reinstall and permanently hide a
 * badge that should already be visible.
 *
 * **The field does not exist yet**, so every function here is written the same way
 * `showsFoundingBadge` was: a loosely-typed, optional-field parameter rather than
 * `MyProfile` itself, so a real fetched profile can be passed in today and everything
 * degrades to "not revealed" until the contract amendment lands — never to "unknown, so
 * show it".
 *
 * **`id` is required here, deliberately, even though nothing below reads it.** A type whose
 * properties are *all* optional is a "weak type" to the compiler, and TypeScript refuses to
 * assign a real, unrelated object to a weak type with zero properties in common — the exact
 * wall CV-110's own `showsFoundingBadge` hit when wired against a real `PlayerSummary`. `id`
 * already exists on every profile shape the app has, so anchoring on it costs nothing and
 * asserts nothing about the field this brief is actually waiting on.
 */
export interface OgRevealProfile {
  id: string;
  isFoundingMember?: boolean | null;
  ogBadgeRevealedAt?: string | null;
}

/** The server's revealed-at instant, or `null` if the field is absent or unset. */
export function ogRevealedAt(profile: OgRevealProfile | null | undefined): string | null {
  return profile?.ogBadgeRevealedAt ?? null;
}

/**
 * True once, for a given revealed instant, on the device that has not already shown it.
 *
 * `lastShownRevealedAt` is whatever this device last persisted (see `og-reveal-store.ts`).
 * Comparing against the instant itself, rather than a boolean "have I shown it", is what
 * makes a lost or cleared store degrade to *showing the popup again* rather than *hiding a
 * badge forever* — the safer of the two failure directions for a celebration screen.
 */
export function shouldShowOgRevealPopup(
  profile: OgRevealProfile | null | undefined,
  lastShownRevealedAt: string | null,
): boolean {
  /**
   * **Eligibility is checked here too, not just the timestamp — 2026-08-25.** The server only
   * stamps `ogBadgeRevealedAt` for a founding member, so today the timestamp alone implies it.
   * That stops being true the moment the cutoff moves, which is a thing the owner deliberately
   * kept changeable: pull `FOUNDING_MEMBER_CUTOFF` earlier and somebody already stamped becomes
   * a non-founder, at which point `showsFoundingBadge` correctly hides their badge while this
   * would still have congratulated them on earning it.
   *
   * Two functions answering one question in different ways is the exact shape `showsFoundingBadge`
   * warns about. They now agree by construction.
   */
  if (profile?.isFoundingMember !== true) return false;
  const revealedAt = ogRevealedAt(profile);
  if (revealedAt === null) return false;
  return revealedAt !== lastShownRevealedAt;
}
