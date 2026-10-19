import { describe, expect, it } from "vitest";
import { resultCardCacheHeaders, resultCardVersion } from "./result-card-version";
import type { ResultCardData } from "./result-card";

const card: ResultCardData = { id: "match", status: "completed", home: { name: "Home", crest: null },
  away: { name: "Away", crest: null }, opponentName: null, result: null, score: null,
  playedCount: 10, ratingsRevealed: false, mvp: null };
const metadata = { venueName: "Pitch", kickoffAt: "2026-10-15T12:00:00Z", timezone: "UTC",
  resultRevision: 0, ratingsRevealedAt: null };

describe("complete public result-card version", () => {
  it("is stable across repeat reads, property order and an already-attached version", () => {
    expect(resultCardVersion(card, metadata)).toMatch(/^rp8-/);
    expect(resultCardVersion({ ...card, version: "old" }, metadata)).toBe(resultCardVersion(card, metadata));
    expect(resultCardVersion({ ...card, home: { crest: null, name: "Home" } }, metadata)).toBe(resultCardVersion(card, metadata));
  });
  it.each([
    { ...card, playedCount: 13 }, { ...card, status: "settled" as const },
    { ...card, squad: { name: 'Owner FC', crest: null } },
    { ...card, squad: { name: 'Owner FC', crest: { id:'lion', primary:'crimson', secondary:'gold' } } },
    { ...card, score: { home: 3, away: 1, pending: true } },
    { ...card, score: { home: 3, away: 1, pending: false } },
    { ...card, ratingsRevealed: true }, { ...card, home: { name: "Renamed", crest: null } },
    { ...card, away: null, opponentName: "Visitors" },
    { ...card, home: { name: "Home", crest: { id: "shield", primary: "green", secondary: "white" } } },
    { ...card, mvp: { name: "Maya", score: 86, raterCount: 3, voted: true } },
  ])("changes for rendered content changes: %j", (changed) => {
    expect(resultCardVersion(changed as ResultCardData, metadata)).not.toBe(resultCardVersion(card, metadata));
  });
  it.each([
    { ...metadata, resultRevision: 2 }, { ...metadata, ratingsRevealedAt: "2026-10-16T12:00:00Z" },
    { ...metadata, venueName: "Other pitch" }, { ...metadata, timezone: "America/Detroit" },
    { ...metadata, kickoffAt: "2026-10-15T13:00:00Z" },
  ])("changes for public metadata changes: %j", (changed) => {
    expect(resultCardVersion(card, changed)).not.toBe(resultCardVersion(card, metadata));
  });
  it("reserves immutable caching for the exact current version", () => {
    const version = resultCardVersion(card, metadata);
    expect(resultCardCacheHeaders(version, version)["CDN-Cache-Control"]).toContain("31536000, immutable");
    expect(resultCardCacheHeaders(null, version)["CDN-Cache-Control"]).toBe("public, max-age=60, stale-while-revalidate=86400");
    expect(resultCardCacheHeaders("obsolete", version)["Cache-Control"]).toBe("no-store");
    expect(resultCardCacheHeaders("fake")["CDN-Cache-Control"]).toBe("no-store");
  });
});

it('invalidates a single-squad poster when its displayed match title changes', () => {
  expect(resultCardVersion({ ...card, title: 'EZ DUB' }, metadata)).not.toBe(resultCardVersion({ ...card, title: 'Rematch' }, metadata));
});
