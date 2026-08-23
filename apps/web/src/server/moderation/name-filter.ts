import { Filter } from "bad-words";

import { ApiError } from "../errors";

/**
 * One server-owned gate for every public name in the product.
 *
 * The package list catches ordinary profanity and slurs. The canonical variants close the
 * inexpensive bypasses that matter for a short display name: compatibility characters,
 * accents, common leetspeak, and separators inserted between letters. We refuse the write
 * instead of silently masking it so the stored identity and every surface stay consistent.
 */
const filter = new Filter();

const LEET = new Map<string, string>([
  ["0", "o"],
  ["1", "i"],
  ["3", "e"],
  ["4", "a"],
  ["5", "s"],
  ["7", "t"],
  ["@", "a"],
  ["$", "s"],
  ["|", "i"],
]);

function canonicalCandidates(value: string): string[] {
  const normalized = value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLocaleLowerCase("en-US");
  const deobfuscated = [...normalized].map((character) => LEET.get(character) ?? character).join("");
  const punctuationStripped = deobfuscated.replace(/[^a-z0-9\s]+/g, "");
  const separatedLettersJoined = punctuationStripped.replace(
    /\b(?:[a-z0-9]\s+){2,}[a-z0-9]\b/g,
    (sequence) => sequence.replace(/\s+/g, ""),
  );
  const compact = deobfuscated.replace(/[^a-z0-9]+/g, "");
  return [...new Set([
    normalized,
    deobfuscated,
    punctuationStripped,
    separatedLettersJoined,
    compact,
  ])].filter(Boolean);
}

export function containsObjectionableName(value: string): boolean {
  return canonicalCandidates(value).some((candidate) => filter.isProfane(candidate));
}

/** Returns the stored, trimmed name or a contract-shaped refusal. */
export function acceptableName(value: string, field = "Name"): string {
  const name = value.trim();
  if (containsObjectionableName(name)) {
    throw new ApiError(
      "validation_failed",
      `${field} contains language that is not allowed`,
    );
  }
  return name;
}
