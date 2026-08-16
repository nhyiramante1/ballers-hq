import type { MatchDetail, MatchPlayer } from "@campus-ball/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AuthedMatchView } from "./authed-match-view";

/**
 * `RsvpControls` is a client component using `useRouter`, which this renderer has not got.
 * Stubbed rather than reshaped: what is worth asserting here is what the *view* states —
 * the counts, who is listed, and whether answering is offered at all. The control's own
 * behaviour is tested where it lives.
 */
vi.mock("./rsvp-controls", () => ({
  RsvpControls: ({ current }: { current: string | null }) => (
    <div data-testid="rsvp-controls">rsvp:{current ?? "none"}</div>
  ),
}));

const player = (overrides: Partial<MatchPlayer> & { id: string }): MatchPlayer => ({
  userId: `user-${overrides.id}`,
  displayName: `Player ${overrides.id}`,
  avatarUrl: null,
  rsvp: "in",
  rsvpAt: "2026-08-16T12:00:00.000Z",
  source: "app",
  isVerified: true,
  checkedInAt: null,
  attendance: "unknown",
  team: null,
  badge: "new",
  ...overrides,
});

const match = (overrides: Partial<MatchDetail> = {}): MatchDetail => ({
  id: "match-1",
  slug: "slug-1",
  status: "filling",
  squad: { id: "squad-1", name: "Calvin Ballers" },
  hostId: "user-host",
  venue: { id: "v", name: "Phi Chi Field", area: "Calvin University", lat: 42.9, lng: -85.5, checkinRadiusM: 120 },
  kickoffAt: "2026-08-20T20:00:00.000Z",
  durationMin: 90,
  minPlayers: 10,
  maxPlayers: null,
  lockedAt: null,
  teamMode: "none",
  notes: null,
  counts: { confirmed: 2, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
  viewer: { isHost: false, rsvp: null, canCheckIn: false, hasCheckedIn: false, canRate: false },
  players: [player({ id: "a" }), player({ id: "b" })],
  roles: [],
  ...overrides,
});

describe("AuthedMatchView", () => {
  it("offers the RSVP control on a match that is still open", () => {
    const html = renderToStaticMarkup(<AuthedMatchView match={match()} />);
    expect(html).toContain("rsvp-controls");
  });

  it("replaces the control with a reason once answering has closed", () => {
    const html = renderToStaticMarkup(<AuthedMatchView match={match({ status: "cancelled" })} />);

    expect(html).not.toContain("rsvp-controls");
    // Absent *and* explained. A section that simply loses its control reads as broken.
    expect(html).toContain("called off");
  });

  /**
   * The invariant, asserted on the rendered page rather than only in the view-model.
   *
   * Confirmed and pending-guest counts are separate numbers and must never be summed. This
   * is the screen a host reads before deciding whether the ball is on, so a merged count
   * here is a decision made on a number that is not true.
   */
  it("states pending guests separately from the confirmed count", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView match={match({ counts: { confirmed: 9, guestsPending: 2, expectedTurnout: null, checkedIn: 0 } })} />,
    );

    expect(html).toContain("9");
    expect(html).toContain("2 guests pending");
    // The sum must not appear as a headline figure anywhere.
    expect(html).not.toContain(">11<");
  });

  it("does not list a guest the host has not approved", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView match={match({
        players: [player({ id: "a" }), player({ id: "guest", displayName: "Unapproved Guest", source: "web_guest", isVerified: false })],
      })} />,
    );

    expect(html).toContain("Player a");
    expect(html).not.toContain("Unapproved Guest");
  });

  it("says so plainly when nobody has answered", () => {
    const html = renderToStaticMarkup(<AuthedMatchView match={match({ players: [] })} />);
    expect(html).toContain("Nobody has answered yet");
  });
});
