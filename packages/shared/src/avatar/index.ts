/**
 * What to draw when there is no photo.
 *
 * Shared because both apps show the same people and a player whose initials differ
 * between the phone and the shared link is a different person as far as the reader is
 * concerned. One rule, two surfaces — the same reason `showsReliabilityMark` moved here.
 *
 * **Placeholders are the normal case, not the exception.** `avatarUrl` is null for every
 * guest, every host-added player, and every fixture in the mock. It is only ever set for
 * an account that signed in with a provider that supplied a picture. So this has to look
 * deliberate rather than like a broken image.
 */

/** Non-letter, non-digit runs, so "Kwame  Osei-Bonsu" and "kwame osei bonsu" agree. */
const WORDS = /[^\p{L}\p{N}]+/u;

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
