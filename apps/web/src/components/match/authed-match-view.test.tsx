import type { MatchDetail, MatchPlayer } from "@campus-ball/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AuthedMatchView } from "./authed-match-view";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

/**
 * `RsvpControls` is a client component using `useRouter`, which this renderer has not got.
 * Stubbed rather than reshaped: what is worth asserting here is what the *view* states —
 * the counts, who is listed, and whether answering is offered at all. The control's own
 * behaviour is tested where it lives.
 */
vi.mock("./rsvp-controls", () => ({
  RsvpControls: ({ match }: { match: MatchDetail }) => (
    <div data-testid="rsvp-controls" data-side-needed={String(match.viewer.sideSelectionNeeded === true)}
      data-home-squad={match.squad.name} data-away-squad={match.awaySquad?.name}
      data-opponent-status={match.opponentResponse?.status}>
      rsvp:{match.viewer.rsvp ?? "none"}
    </div>
  ),
}));

/**
 * Stubbed for the same reason, and it keeps the identifying half. What this file is asking
 * is *which rows were offered a vouch* — the decision the view makes — so the stub renders
 * the label naming the player and nothing else. Whether the button posts, disables and
 * reports a failure is tested where that behaviour lives.
 */
vi.mock("./vouch-button", () => ({
  VouchButton: ({ displayName, undo = false }: { displayName: string; undo?: boolean }) => (
    <button type="button" aria-label={undo
      ? `Undo the vouch for ${displayName}`
      : `Vouch that ${displayName} was there`}>
      {undo ? "Undo vouch" : "They were there"}
    </button>
  ),
}));

vi.mock("./add-player-controls", () => ({ AddPlayerControls: () => null }));

vi.mock("./guest-approval-controls", () => ({
  GuestApprovalControls: ({ displayName }: { displayName: string }) => (
    <span aria-label={`Guest controls for ${displayName}`}>Approve Reject</span>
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
  lineupSlot: null,
  badge: "new",
  ...overrides,
});

const match = (overrides: Partial<MatchDetail> = {}): MatchDetail => ({
  id: "match-1",
  slug: "slug-1",
  status: "filling",
  squad: { id: "squad-1", name: "Calvin Ballers", timezone: "America/Detroit", crest: null },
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
  ratingReceived: null,
  lineup: { revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false, teamColours: { a: "green", b: "white" } },
  viewer: { isHost: false, rsvp: null, canCheckIn: false, hasCheckedIn: false, canRate: false, attendance: "unknown", ratingsGiven: [] },
  players: [player({ id: "a" }), player({ id: "b" })],
  roles: [],
  ...overrides,
});

describe("AuthedMatchView", () => {
  it.each(['no_show', 'present', 'late'] as const)('does not present a late RSVP as arrival for %s', attendance => {
    const detail = match({ status: 'completed', players: [player({ id: 'walk', commitment: 'walk_in', attendance,
      firstCommittedAt: '2026-08-16T12:02:00.000Z', checkedInAt: null })] });
    const html = renderToStaticMarkup(<AuthedMatchView viewerId={null} match={detail} />);
    expect(html.includes('Joined on the day')).toBe(attendance !== 'no_show');
  });
  it("offers the RSVP control on a match that is still open", () => {
    const html = renderToStaticMarkup(<AuthedMatchView viewerId={null} match={match()} />);
    expect(html).toContain("rsvp-controls");
  });

  it.each(["accepted", "pending"] as const)("passes named squads and the %s opponent state into the RSVP control", status => {
    const detail = match();
    detail.awaySquad = { ...detail.squad, id: "away", name: "Campus United" };
    detail.opponentResponse = { status, respondedAt: null };
    detail.viewer.sideSelectionNeeded = true;
    detail.viewer.viewerSquadId = null;
    const html = renderToStaticMarkup(<AuthedMatchView viewerId="dual-member" match={detail} />);
    expect(html).toContain('data-side-needed="true"');
    expect(html).toContain('data-home-squad="Calvin Ballers"');
    expect(html).toContain('data-away-squad="Campus United"');
    expect(html).toContain(`data-opponent-status="${status}"`);
  });

  it("replaces the control with a reason once answering has closed", () => {
    const html = renderToStaticMarkup(<AuthedMatchView viewerId={null} match={match({ status: "cancelled" })} />);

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
      <AuthedMatchView viewerId={null} match={match({ counts: { confirmed: 9, guestsPending: 2, expectedTurnout: null, checkedIn: 0 } })} />,
    );

    expect(html).toContain("9");
    expect(html).toContain("2 guests pending");
    // The sum must not appear as a headline figure anywhere.
    expect(html).not.toContain(">11<");
  });

  it("does not list a guest the host has not approved", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView viewerId={null} match={match({
        players: [player({ id: "a" }), player({ id: "guest", displayName: "Unapproved Guest", source: "web_guest", isVerified: false })],
      })} />,
    );

    expect(html).toContain("Player a");
    expect(html).not.toContain("Unapproved Guest");
  });

  it("offers both guest decisions when the server grants guest-management authority", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView viewerId="user-manager" match={match({
        viewer: {
          isHost: false,
          canManageGuests: true,
          rsvp: null,
          canCheckIn: false,
          hasCheckedIn: false,
          canRate: false,
          attendance: "unknown",
          ratingsGiven: [],
        },
        players: [
          player({ id: "a" }),
          player({
            id: "guest",
            displayName: "Pending Manager Guest",
            source: "web_guest",
            isVerified: false,
          }),
        ],
      })} />,
    );

    expect(html).toContain("Pending guests · 1");
    expect(html).toContain("Pending Manager Guest");
    expect(html).toContain("Guest controls for Pending Manager Guest");
  });

  it("says so plainly when nobody has answered", () => {
    const html = renderToStaticMarkup(<AuthedMatchView viewerId={null} match={match({ players: [] })} />);
    expect(html).toContain("Nobody has answered yet");
  });
});

/**
 * CV-35 — the record of what happened, on the web surface.
 *
 * `attendanceReview` itself is tested in `packages/shared`, over the rows, the aggregate and
 * the permission. What is asserted here is the part only this file can get wrong: that the
 * section appears on the right matches, that the control is rendered for the rows the rule
 * allowed and no others, and that `viewerId` actually reaches the rule — a prop threaded
 * through a component and then dropped type-checks perfectly.
 */
describe("AuthedMatchView — attendance", () => {
  const absent = player({ id: "absent", displayName: "Kofi", userId: "user-kofi", attendance: "no_show" });
  const played = player({ id: "played", displayName: "Ama", userId: "user-ama", attendance: "present" });

  const finished = (overrides: Partial<MatchDetail> = {}): MatchDetail =>
    match({ status: "completed", players: [played, absent], ...overrides });

  it("says nothing about attendance on a match that has not been played", () => {
    const html = renderToStaticMarkup(<AuthedMatchView viewerId="user-me" match={match()} />);
    expect(html).not.toContain("What happened");
  });

  it("states the record once the match is over", () => {
    const html = renderToStaticMarkup(<AuthedMatchView viewerId="user-me" match={finished()} />);

    expect(html).toContain("What happened");
    expect(html).toContain("Marked absent");
    expect(html).toContain("1 played · 1 marked absent");
  });

  it("offers no correction to a signed-in player who was not there", () => {
    // Not a host, not checked in: `decideVouch` refuses them, so the button would be a
    // control whose only outcome is a 403.
    const html = renderToStaticMarkup(<AuthedMatchView viewerId="user-me" match={finished()} />);
    expect(html).not.toContain("They were there");
  });

  it("offers the host the correction on the absence, and only there", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView viewerId="user-host" match={finished({ viewer: { isHost: true, rsvp: "in", canCheckIn: false, hasCheckedIn: false, canRate: false, attendance: "unknown", ratingsGiven: [] } })} />,
    );

    expect(html).toContain("Vouch that Kofi was there");
    // `present` needs no correcting, and `decideVouch` treats it as a no-op.
    expect(html).not.toContain("Vouch that Ama was there");
  });

  it("withholds the correction on the viewer's own absence", () => {
    /**
     * The reason `viewerId` is a required prop. This viewer is the host *and* checked in, so
     * every other test in the rule passes and `isSelf` is the only thing that can refuse it —
     * which means a `viewerId` that never reaches the rule shows up here and nowhere else.
     */
    const html = renderToStaticMarkup(
      <AuthedMatchView
        viewerId="user-kofi"
        match={finished({ viewer: { isHost: true, rsvp: "in", canCheckIn: false, hasCheckedIn: true, canRate: false, attendance: "unknown", ratingsGiven: [] } })}
      />,
    );

    expect(html).not.toContain("Vouch that Kofi was there");
  });

  it("names the voucher and offers the server-authorized undo on the same row", () => {
    const vouched = player({
      id: "vouched",
      displayName: "Kofi",
      attendance: "present",
      attendanceVouchedBy: { userId: "user-ama", displayName: "Ama" },
      canUndoAttendanceVouch: true,
      canVouchAttendance: false,
    });
    const html = renderToStaticMarkup(
      <AuthedMatchView viewerId="user-host" match={finished({ players: [vouched] })} />,
    );

    expect(html).toContain("Vouched by Ama");
    expect(html).toContain("Undo the vouch for Kofi");
    expect(html).not.toContain("Vouch that Kofi was there");
  });

  it("says how many were never marked without stating a verdict on them", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView viewerId="user-me" match={finished({ players: [played, absent, player({ id: "quiet", displayName: "Yaw" })] })} />,
    );

    expect(html).toContain("1 not recorded");
    // A verdict nobody reached. The count says it without attaching it to a name.
    expect(html).not.toContain("Unknown");
  });

  it("says the record is final once the match has settled", () => {
    const html = renderToStaticMarkup(<AuthedMatchView viewerId="user-me" match={finished({ status: "settled" })} />);
    expect(html).toContain("This record is final");
  });

  it("does not imply a record was taken when none was", () => {
    const html = renderToStaticMarkup(
      <AuthedMatchView viewerId="user-me" match={finished({ players: [player({ id: "quiet", displayName: "Yaw" })] })} />,
    );

    expect(html).toContain("No attendance was recorded for this ball");
  });
});
