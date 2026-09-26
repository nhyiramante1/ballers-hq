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
 * The comparison stays on a small profile-shaped interface rather than coupling this pure
 * transition rule to a screen or transport. Missing eligibility or reveal data always
 * degrades to "do not announce" — never to "unknown, so show it".
 *
 * **`id` is required here, deliberately.** Besides anchoring this structural type to a real
 * profile, it proves the before/after snapshots belong to the same account. A type whose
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
 * True only for the same account's hidden-to-visible transition caused by this check-in.
 *
 * `lastShownRevealedAt` is whatever this device last persisted (see `og-reveal-store.ts`).
 * The before snapshot is the critical guard: clearing local storage or installing a live
 * update must not congratulate somebody who could already see their badge. The persisted
 * instant is a second, account-scoped guard against replaying the same transition.
 */
export function shouldShowOgRevealPopup(
  beforeCheckIn: OgRevealProfile | null | undefined,
  afterCheckIn: OgRevealProfile | null | undefined,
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
  if (beforeCheckIn?.id !== afterCheckIn?.id) return false;
  if (beforeCheckIn?.isFoundingMember === true && ogRevealedAt(beforeCheckIn) !== null) return false;
  if (afterCheckIn?.isFoundingMember !== true) return false;
  const revealedAt = ogRevealedAt(afterCheckIn);
  if (revealedAt === null) return false;
  return revealedAt !== lastShownRevealedAt;
}
