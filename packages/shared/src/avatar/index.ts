/**
 * What to draw when there is no photo.
 *
 * Shared because both apps show the same people and a player whose initials differ
 * between the phone and the shared link is a different person as far as the reader is
 * concerned. One rule, two surfaces — the same reason `showsReliabilityMark` moved here.
 *
 * **Placeholders are the normal case, not the exception.** `avatarUrl` is null for every guest
 * and host-added player, and in production it is only set for an account whose provider supplied
 * a picture. The fictional demo is intentionally richer and carries private `demo-avatar:`
 * references resolved only by mobile. The fallback still has to look deliberate rather than like
 * a broken image everywhere else.
 */

/** Non-letter, non-digit runs, so "Kwame  Osei-Bonsu" and "kwame osei bonsu" agree. */
const WORDS = /[^\p{L}\p{N}]+/u;

/**
 * Bundled identities used only by the fictional mobile demo.
 *
 * The value travels through the existing nullable `avatarUrl` field so every mock response keeps
 * one shape. It is deliberately a non-URL scheme: mobile resolves it to a bundled asset, while
 * web treats it as having no remotely loadable photo and keeps the honest initials fallback.
 */
export const DEMO_AVATAR = [
  "marcus-hale",
  "danny-okafor",
  "theo-brandt",
  "sam-whitaker",
  "ellis-park",
  "jonah-reyes",
  "caleb-nwosu",
  "isaac-lindqvist",
  "owen-delgado",
  "tobias-meyer",
  "riley-chen",
  "andre-boone",
  "miles-ferreira",
  "gabe-vandermolen",
  // 2026-09-22: the six extra players borrowed these faces from the base roster, so the demo
  // showed one person twice on one pitch. They have their own now, as do the three discovery
  // players a reviewer meets in search.
  "nate-okonkwo",
  "luis-ortega",
  "kofi-asante",
  "ben-carter",
  "dev-patel",
  "sean-murphy",
  "akosua-mensah",
  "kwame-boateng",
  "maya-brooks",
  // Squad depth, 2026-09-22: three squads could not field a seven-a-side. Their photographs are
  // the grab-bag kind a real squad has — a bag of gloves, a boot, a notebook on a bench.
  "femi-adeyemi",
  "hugo-marchetti",
  "dominic-shaw",
] as const;

export type DemoAvatar = (typeof DEMO_AVATAR)[number];

const DEMO_AVATAR_PREFIX = "demo-avatar:";

export function demoAvatarUrl(avatar: DemoAvatar): string {
  return `${DEMO_AVATAR_PREFIX}${avatar}`;
}

/**
 * **Whether this is a demo reference at all, recognised or not — CV-159, second pass.**
 *
 * `demoAvatarFromUrl` answers a narrower question: *which* demo avatar, `null` for an id this
 * build does not know. Using it as the fallback guard therefore protected only the case the
 * compiler already makes impossible — `DEMO_AVATAR_ART` is `Record<DemoAvatar, unknown>` and
 * `PLAYER_AVATARS` carries a `satisfies` clause, so a recognised id with no asset cannot exist —
 * while an **unrecognised** id, which is the case that can genuinely occur, still fell through to
 * a URI loader and drew the blank circle.
 *
 * The prefix is the honest test: anything wearing the private scheme has no network meaning,
 * whether or not this build knows the name after it.
 */
export function isDemoAvatarUrl(avatarUrl: string | null): boolean {
  return avatarUrl !== null && avatarUrl.startsWith(DEMO_AVATAR_PREFIX);
}

export function demoAvatarFromUrl(avatarUrl: string | null): DemoAvatar | null {
  if (avatarUrl === null || !avatarUrl.startsWith(DEMO_AVATAR_PREFIX)) return null;
  const candidate = avatarUrl.slice(DEMO_AVATAR_PREFIX.length);
  return DEMO_AVATAR.find((avatar) => avatar === candidate) ?? null;
}

/**
 * One or two characters for the circle.
 *
 * Two words give first-of-first and first-of-last; one word gives its first character.
 * Deliberately not the first two characters of a single word — "Sam" would read as "SA",
 * which looks like a truncation bug rather than a monogram.
 *
 * Uses code points rather than `charAt`, so a name beginning with an emoji or an
 * astral-plane character yields that character instead of half of a surrogate pair.
 */
export function initialsFor(displayName: string): string {
  const words = displayName.trim().split(WORDS).filter(Boolean);
  if (words.length === 0) return "?";
  const first = [...words[0]!][0] ?? "";
  if (words.length === 1) return first.toLocaleUpperCase();
  const last = [...words[words.length - 1]!][0] ?? "";
  return (first + last).toLocaleUpperCase();
}

/**
 * Whether the avatar should be announced to a screen reader.
 *
 * Beside a visible name it must not be: the reader already says the name, and an avatar
 * with its own label makes every roster row announce the same person twice. Standing
 * alone — a header crest, say — it needs one.
 */
export function avatarAccessibility(
  displayName: string,
  nameIsVisible: boolean,
): { hidden: true } | { hidden: false; label: string } {
  return nameIsVisible ? { hidden: true } : { hidden: false, label: displayName };
}
