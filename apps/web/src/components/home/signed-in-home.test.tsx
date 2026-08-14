import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SignedInHome } from "./signed-in-home";
import type { HomeMatch } from "@/view-models/home";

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
      canRate: false,
    },
    ...matchOverrides,
  };
}

describe("SignedInHome", () => {
  it("leads with the match you are in, and says what you answered", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        displayName="Marcus"
        matches={[match({ id: "a", viewerRsvp: "conditional", counts: { confirmed: 8, guestsPending: 0, expectedTurnout: 6.2, checkedIn: 0 } })]}
      />,
    );

    expect(html).toContain("Your next ball");
    expect(html).toContain("Phi Chi Field");
    expect(html).toContain("You&#x27;re in if it locks");
    expect(html).toContain("~6");
    expect(html).toContain('href="/m/slug-a"');
  });

  it("shows the first-ball panel with no dead call-to-action", () => {
    const html = renderToStaticMarkup(<SignedInHome displayName="Marcus" matches={[]} />);

    expect(html).toContain("Nobody has called one yet");
    // Calling a ball exists only in the mobile app; there is no web route for it. A
    // button here would be the dead control the landing page's own docblock argues
    // against, so the panel explains instead. If a create route lands, this assertion
    // is the one that should be updated deliberately rather than quietly.
    expect(html).not.toContain("<button");
    expect(html).not.toContain('href="/create"');
    expect(html).not.toContain('href="/new"');
  });

  it("never shows the first-ball panel while something is joinable", () => {
    const html = renderToStaticMarkup(
      <SignedInHome displayName="Marcus" matches={[match({ id: "open" })]} />,
    );

    expect(html).not.toContain("Nobody has called one yet");
    expect(html).toContain("One ball you haven&#x27;t answered");
  });

  it("counts the unanswered balls in the heading", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        displayName="Marcus"
        matches={[match({ id: "a" }), match({ id: "b", kickoffAt: "2026-08-16T20:00:00.000Z" })]}
      />,
    );

    expect(html).toContain("2 balls you haven&#x27;t answered");
  });

  it("gives each match exactly one way in", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        displayName="Marcus"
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
    const ways = (id: string) => html.split(`href="/m/slug-${id}"`).length - 1;
    expect(ways("a")).toBe(1);
    expect(ways("b")).toBe(1);
  });

  it("offers no control that leaves the screen's subject", () => {
    const html = renderToStaticMarkup(
      <SignedInHome displayName="Marcus" matches={[match({ id: "a", viewerRsvp: "in" })]} />,
    );

    // A control that starts a *different* match must not sit among controls acting on the
    // one being shown. There is no create route on web yet, so the correct count is zero;
    // when one lands it goes after every section, not inside the card, and this assertion
    // is what forces that to be a deliberate edit.
    expect(html).not.toMatch(/call (a|for) ball/i);
  });

  it("keeps guests pending out of the confirmed figure", () => {
    const html = renderToStaticMarkup(
      <SignedInHome
        displayName="Marcus"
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
