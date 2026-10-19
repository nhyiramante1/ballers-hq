import type { MatchDetail } from "@campus-ball/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RsvpControls, defaultSubmit } from "./rsvp-controls";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const match = {
  id: "match-1",
  squad: { id: "home", name: "Calvin Ballers", timezone: "America/Detroit", crest: null },
  awaySquad: { id: "away", name: "Campus United", timezone: "America/Detroit", crest: null },
  opponentResponse: { status: "accepted", respondedAt: null },
  viewer: {
    rsvp: null, sideSelectionNeeded: true, viewerSquadId: null,
    isHost: false, canCheckIn: false, hasCheckedIn: false,
    canRate: false, attendance: "unknown", ratingsGiven: [],
  },
} satisfies Pick<MatchDetail, "id" | "squad" | "awaySquad" | "opponentResponse" | "viewer">;

describe("RsvpControls squad-side selection", () => {
  it("requires a named squad choice before any first answer, including out", () => {
    const html = renderToStaticMarkup(<RsvpControls match={match} />);
    expect(html).toContain("Choose your squad");
    expect(html).toContain("Calvin Ballers");
    expect(html).toContain("Campus United");
    expect(html).toContain("cannot be changed for this match");
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).not.toMatch(/ checked(?:=|\s|>)/);
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(3);
    expect(html).toContain("I&#x27;m out");
  });

  it.each(["pending", "declined", null, undefined] as const)("does not offer or require sides before acceptance (%s)", status => {
    const pending = { ...match, opponentResponse: status ? { status, respondedAt: null } : status };
    const html = renderToStaticMarkup(<RsvpControls match={pending} />);
    expect(html).not.toContain("Choose your squad");
    expect(html).not.toContain('type="radio"');
    expect(html).not.toMatch(/<button[^>]*disabled=""/);
    expect(html).toContain("I&#x27;m in");
    expect(html).toContain("In if it locks");
    expect(html).toContain("I&#x27;m out");
  });

  it.each([
    { label: "ordinary match", awaySquad: null, viewer: match.viewer },
    { label: "unambiguous member", awaySquad: match.awaySquad, viewer: { ...match.viewer, sideSelectionNeeded: false } },
    { label: "legacy payload", awaySquad: match.awaySquad, viewer: { ...match.viewer, sideSelectionNeeded: undefined } },
    { label: "existing roster side", awaySquad: match.awaySquad, viewer: { ...match.viewer, viewerSquadId: "away" } },
  ])("keeps normal answering available for $label", ({ awaySquad, viewer }) => {
    const html = renderToStaticMarkup(<RsvpControls match={{ ...match, awaySquad, viewer }} />);
    expect(html).not.toContain('type="radio"');
    expect(html).not.toMatch(/<button[^>]*disabled=""/);
  });

  it("names an existing side without offering a later change", () => {
    const html = renderToStaticMarkup(<RsvpControls match={{ ...match, viewer: { ...match.viewer, viewerSquadId: "away" } }} />);
    expect(html).toContain("Representing Campus United");
    expect(html).not.toContain('type="radio"');
  });

  it("preserves the server-assigned waitlist explanation", () => {
    const html = renderToStaticMarkup(<RsvpControls match={{ ...match, viewer: { ...match.viewer, viewerSquadId: "home", rsvp: "waitlist" } }} />);
    expect(html).toContain("You are on the waitlist");
    expect(html).not.toContain('aria-pressed="true"');
  });
});

describe("RSVP transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["in", "conditional", "out"] as const)("sends the chosen squad with a first %s answer", async (rsvp) => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    await defaultSubmit("match/id", rsvp, "away");
    expect(fetcher).toHaveBeenCalledWith("/api/matches/match%2Fid/rsvp", expect.objectContaining({
      method: "POST", body: JSON.stringify({ rsvp, squadId: "away" }),
    }));
  });

  it("does not invent a squad for ordinary or already-resolved answers", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    await defaultSubmit("match-1", "out");
    expect(fetcher).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ body: '{"rsvp":"out"}' }));
  });

  it("surfaces a server refusal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "An existing roster side cannot be changed" }, { status: 400 })));
    await expect(defaultSubmit("match-1", "in", "away")).rejects.toThrow("An existing roster side cannot be changed");
  });

  it("provides a fallback when an error response is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", { status: 503 })));
    await expect(defaultSubmit("match-1", "out")).rejects.toThrow("Could not save your answer.");
  });
});
