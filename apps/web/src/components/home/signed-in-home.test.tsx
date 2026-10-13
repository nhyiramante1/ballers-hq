import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SignedInHome } from "./signed-in-home";
import type { HomeMatch } from "@/view-models/home";

/**
 * The clock is frozen because this component reads the real one and these fixtures are
 * fixed instants.
 *
 * Without it the file rots on a schedule. Two tests here went red on 2026-08-15 at 20:00Z
 * against an untouched `main` — the fixture kickoff below is that exact instant, so the
 * matches stopped being joinable mid-afternoon and the suite began failing for a reason
 * with nothing to do with the code. `main` was correctly verified green that morning; the
 * verification simply expired.
 *
 * Frozen rather than made relative (`now + 8h`), because a fixture that moves every run
 * hides the off-by-one at the boundary that a fixed instant would catch.
 *
 * Note what does *not* need this: most fixed-date tests in this repo pass an explicit `now`
 * into a pure function, and those cannot rot. A test only needs a frozen clock when the code
 * under test reads the clock itself — `SignedInHome` calls `homeSections(matches)` without a
 * `now`, deliberately, since threading one through as a prop would be reshaping the
 * component to suit the harness.
 */
const NOW = new Date("2026-08-15T12:00:00.000Z");
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

/**
 * `next/link` reads router context, which this renderer has not got — the same wall
 * `SessionNavView` hit. That component took its client control as a slot because the
 * thing worth asserting was the header's own logic; here the link *is* the assertion
 * (which match does a row point at), so the framework boundary is stubbed instead and
 * the `href` is still checked for real. Reshaping a card to route its own navigation
 * through props would be distorting the component to suit the harness.
 */
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

/**
 * Rendered rather than inspected, and server-rendered rather than driven in a browser:
 * `/` imports `session.ts`, which imports `auth.ts`, which asserts the OAuth env at
 * module load. Without provider credentials the route 500s before any of this paints —
 * so a browser pass would prove nothing about the markup here. Same reasoning that put
 * `SessionNavView` behind `renderToStaticMarkup`.
 */
function match(
  overrides: Partial<HomeMatch> & { id: string; viewerRsvp?: HomeMatch["viewer"]["rsvp"] },
): HomeMatch {
  const { viewerRsvp = null, ...matchOverrides } = overrides;
  return {
    slug: `slug-${overrides.id}`,
    status: "filling",
    squad: { id: "squad-1", name: "Calvin Ballers", timezone: "America/Detroit", crest: null },
    hostId: "user-host",
    venue: {
      id: "venue-1",
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.928627,
      lng: -85.58033,
      checkinRadiusM: 120,
    },
    kickoffAt: "2026-08-15T20:00:00.000Z",
    durationMin: 90,
    minPlayers: 10,
    maxPlayers: null,
    lockedAt: null,
    teamMode: "none",
    notes: null,
    counts: { confirmed: 6, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
    viewer: {
      isHost: false,
      rsvp: viewerRsvp,
      canCheckIn: false,
      hasCheckedIn: false,
      canRate: false, attendance: "unknown",
      ratingsGiven: [],
    },
    ...matchOverrides,
  };
}

describe("SignedInHome", () => {
  /**
   * **CV-68's reachability, asserted because its absence is what blocked the branch.** The
   * squads page shipped correct and linked from nowhere — reachable by typing the URL, which is
   * CV-72's shape one branch later.
   *
   * Unconditional on purpose: the "New ball" control beside it is hidden in the first-ball state
   * because `FirstBallPanel` carries that action instead, and squads has no such second home.
   * Somebody in no squad is exactly who needs the link, and that is the state a gate would hide
   * it in — so the empty case is asserted rather than assumed.
   */
  it("links to squads, including for somebody with no matches at all", () => {
    for (const matches of [[], [match({ id: "a", viewerRsvp: "in" })]]) {
      const html = renderToStaticMarkup(<SignedInHome matches={matches} />);
      expect(html).toContain('href="/squads"');
      expect(html).toContain("Squads");
    }
  });

  it("leads with the match you are in, and says what you answered", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        matches={[match({ id: "a", viewerRsvp: "conditional", counts: { confirmed: 8, guestsPending: 0, expectedTurnout: 6.2, checkedIn: 0 } })]}
      />,
    );

    expect(html).toContain("Your next ball");
    expect(html).toContain("Phi Chi Field");
    expect(html).toContain("You&#x27;re in if it locks");
    expect(html).toContain("~6");
    // Points at the authenticated route, not the public poster. CV-32: the poster's only
    // action is a *guest* tap-in, so sending a signed-in member there offered them a shadow
    // profile on an account they already had.
    expect(html).toContain('href="/matches/a"');
    expect(html).not.toContain('href="/m/slug-a"');
  });

  it("leads the empty state with the labelled action", () => {
    const html = renderToStaticMarkup(<SignedInHome matches={[]} />);

    expect(html).toContain("Nobody has called one yet");
    // This assertion is the one CV-9 wrote inverted, when `/create` did not exist and a
    // button here would have been a dead control. CV-12 built the route, so it was
    // updated on purpose rather than quietly deleted when it went red — which is what
    // shipping the honest empty state bought.
    expect(html).toContain('href="/create"');
    expect(html).toContain("Call a match");
  });

  it("keeps the compact action out of the empty state, where the full one leads", () => {
    const empty = renderToStaticMarkup(<SignedInHome matches={[]} />);
    // Exactly one route in: a corner control beside the heading *and* the panel's primary
    // button would put the same action on screen twice at two weights.
    expect(empty.split('href="/create"').length - 1).toBe(1);
    expect(empty).not.toContain("New ball");
  });

  it("never shows the first-ball panel while something is joinable", () => {
    const html = renderToStaticMarkup(
      <SignedInHome matches={[match({ id: "open" })]} />,
    );

    expect(html).not.toContain("Nobody has called one yet");
    expect(html).toContain("Upcoming matches");
  });

  /**
   * **Replaces a test that counted unanswered balls in the heading.** That heading is gone:
   * it described the reader's answer rather than the passage of time, which is why a match
   * answered `out` had nowhere to go and vanished off the screen entirely. A heading about
   * time cannot drop a match, because every upcoming match is upcoming whatever you said.
   *
   * The count moved onto the cards as badges, so this asserts the thing that actually
   * matters now — that an answered match is still rendered, and says which answer.
   */
  it("keeps an answered match on the screen and states the answer on its card", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        matches={[
          match({ id: "a", viewerRsvp: "out" }),
          match({ id: "b", kickoffAt: "2026-08-16T20:00:00.000Z" }),
        ]}
      />,
    );

    expect(html).toContain("Upcoming matches");
    // The match the old screen deleted.
    expect(html).toContain("You&#x27;re out");
    // And the unanswered one is the only row carrying the invitation.
    expect(html).toContain("You haven&#x27;t answered");
    expect(html.match(/Answer this/g) ?? []).toHaveLength(1);
  });

  it("titles the page Dashboard rather than claiming a ball belongs to the reader", () => {
    const html = renderToStaticMarkup(
      <SignedInHome matches={[match({ id: "a" })]} />,
    );

    expect(html).toContain("Dashboard");
    expect(html).not.toContain("Jackson Storm&rsquo;s ball");
    expect(html).not.toContain("Storm’s ball");
  });

  it("gives each match exactly one way in", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        matches={[
          match({ id: "a", viewerRsvp: "in" }),
          match({ id: "b", kickoffAt: "2026-08-16T20:00:00.000Z" }),
        ]}
      />,
    );

    // The mobile hero grew a pressable card *and* a button to the same destination. The
    // dominant card names its action with a button and is not itself a link; the rows are
    // whole-row links with no button. Two controls pointing at one match is the defect
    // this counts — and on web it would also nest an anchor inside an anchor.
    const ways = (id: string) => html.split(`href="/matches/${id}"`).length - 1;
    expect(ways("a")).toBe(1);
    expect(ways("b")).toBe(1);
  });

  it("keeps the new-ball control out of the subject's action group", () => {
    const html = renderToStaticMarkup(
      <SignedInHome matches={[match({ id: "a", viewerRsvp: "in" })]} />,
    );

    // A control that starts a *different* match must not sit among controls acting on the
    // one being shown — the mobile defect in `5270acb`. It appears exactly once, and it
    // appears *before* the card, because it lives beside the heading rather than inside
    // or after the match it would otherwise be read as acting on.
    expect(html.split('href="/create"').length - 1).toBe(1);
    expect(html.indexOf('href="/create"')).toBeLessThan(html.indexOf("Your next ball"));
    expect(html).toContain("New ball");
  });

  it("keeps guests pending out of the confirmed figure", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        matches={[match({ id: "a", viewerRsvp: "in", counts: { confirmed: 8, guestsPending: 2, expectedTurnout: null, checkedIn: 0 } })]}
      />,
    );

    // 8 confirmed and 2 pending must never render as 10.
    expect(html).toContain("Guests pending");
    expect(html).not.toContain(">10<");
    // No history yet, so no estimate is invented.
    expect(html).not.toContain("Likely to show");
  });
});

/**
 * CV-31 — reported by the owner from a real second account: "I only see the called ball
 * and can't do anything else."
 *
 * The two controls that offer calling a ball are gated on conditions with a hole between
 * them. `New ball` renders only when `sections.next` exists — that is, when you are already
 * *in* a match. `FirstBallPanel` renders only when `next` is null **and** nothing is
 * joinable. So the state where you are in nothing and somebody else's ball is open falls
 * between both, and the screen offers no way to call one.
 *
 * That state is not an edge case: it is what every account except the first host sees on the
 * day they join.
 */
describe("SignedInHome — a member who has not answered anything", () => {
  it("still offers a way to call a ball when someone else's is the only thing open", () => {
    const html = renderToStaticMarkup(
      <SignedInHome matches={[match({ id: "a" })]} />,
    );

    // Not asserting which control, because that is a design decision in OG's lane — only
    // that the route out of this state is reachable at all.
    expect(html).toContain('href="/create"');
  });
});
