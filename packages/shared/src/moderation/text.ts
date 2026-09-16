import { Filter } from "bad-words";

const filter = new Filter();
const LEET = new Map<string, string>([
  ["0", "o"], ["1", "i"], ["3", "e"], ["4", "a"], ["5", "s"], ["7", "t"],
  ["@", "a"], ["$", "s"], ["|", "i"],
]);

function normalizedAndDeobfuscated(value: string): [string, string] {
  const normalized = value.normalize("NFKD").replace(/\p{Mark}/gu, "").toLocaleLowerCase("en-US");
  return [normalized, [...normalized].map((character) => LEET.get(character) ?? character).join("")];
}

export function containsObjectionableName(value: string): boolean {
  const [normalized, deobfuscated] = normalizedAndDeobfuscated(value);
  const punctuationStripped = deobfuscated.replace(/[^a-z0-9\s]+/g, "");
  const separatedLettersJoined = punctuationStripped.replace(
    /\b(?:[a-z0-9]\s+){2,}[a-z0-9]\b/g,
    (sequence) => sequence.replace(/\s+/g, ""),
  );
  const compact = deobfuscated.replace(/[^a-z0-9]+/g, "");
  return [...new Set([normalized, deobfuscated, punctuationStripped, separatedLettersJoined, compact])]
    .filter(Boolean).some((candidate) => filter.isProfane(candidate));
}

export function containsObjectionableText(value: string): boolean {
  const [normalized, deobfuscated] = normalizedAndDeobfuscated(value);
  // Join separators only inside a deliberately separated token. Never compact a whole
  // sentence: doing that makes innocent adjacent words form a prohibited substring.
  const joinedTokens = deobfuscated.replace(
    /\b(?:[a-z0-9][^a-z0-9\s]+){2,}[a-z0-9]\b/g,
    (token) => token.replace(/[^a-z0-9]+/g, ""),
  );
  return [...new Set([normalized, deobfuscated, joinedTokens])]
    .filter(Boolean).some((candidate) => filter.isProfane(candidate));
}
