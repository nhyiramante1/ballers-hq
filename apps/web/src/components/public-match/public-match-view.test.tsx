import { createMockApi } from "@campus-ball/shared/mock";
import { publicMatchUrl } from "@campus-ball/shared/linking";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * `next/link` reads router context on render and resolves its own React copy, so
 * `renderToStaticMarkup` outside a Next request throws. This suite asserts produced HTML rather
 * than client navigation, so the link degrades to the anchor it renders anyway — see the same
 * stub in `legal/policy-pages.test.tsx`, added when the shared footer moved to next/link.
 */
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) =>
    <a href={href} {...rest}>{children as never}</a>,
}));

import { PublicMatchView, publicFinalResultCopy } from "./public-match-view";

describe("PublicMatchView", () => {
  it("omits an empty Kit section and retains recorded kit", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    for (const status of ['completed', 'settled', 'filling'] as const) {
      expect(renderToStaticMarkup(<PublicMatchView match={{ ...match, status, roles: [] }} />)).not.toContain('>Kit<');
    }
    expect(renderToStaticMarkup(<PublicMatchView match={match} />)).toContain('>Kit<');
  });

  it("names the rating action and squad-local deadline before the roster", async () => {
    const match = { ...await createMockApi().getPublicMatch("match-on"),
      status: "completed" as const, timezone: "America/New_York",
      ratingsOpenUntil: "2026-10-15T21:30:00.000Z",
    };
    const html = renderToStaticMarkup(<PublicMatchView match={match} />);
    expect(html).toContain(`href="realballers://m/${match.slug}"`);
    expect(html).toContain(">Rate your teammates<");
    expect(html).toContain("Ratings are open until Thursday, October 15 at 5:30 PM.");
    expect(html.indexOf(">Rate your teammates<")).toBeLessThan(html.indexOf("Confirmed ·"));
    expect(html).not.toContain("—");

    for (const closed of [
      { ...match, status: "settled" as const },
      { ...match, status: "cancelled" as const },
      { ...match, status: "filling" as const },
      { ...match, ratingsOpenUntil: null },
      { ...match, ratingsOpenUntil: undefined },
    ]) {
      const closedHtml = renderToStaticMarkup(<PublicMatchView match={closed} />);
      expect(closedHtml).toContain(">Open in Ballers HQ<");
      expect(closedHtml).not.toContain("Rate your teammates");
      expect(closedHtml).not.toContain("Ratings are open until");
    }
  });

  it.each(["completed", "settled"] as const)("shows the played record for a %s off-app match", async status => {
    const open = await createMockApi().getPublicMatch("friday-fill");
    const match = {
      ...open, status, rosterKind: "played" as const, guestSquadChoices: [],
      players: open.players.slice(0, 2).map(player => ({ ...player, isVerified: false })),
      result: { status: "final" as const, outcome: "home_win" as const, homeScore: 3, awayScore: 1,
        homeName: "Jama Black Stars", awayName: "Caucasian Invasion" },
    };
    const html = renderToStaticMarkup(<PublicMatchView match={match} />);
    expect(html).toContain("Jama Black Stars 3–1 Caucasian Invasion");
    expect(html).toContain("Played · 2");
    expect(html).toContain("2 played");
    expect(html).toContain("Everyone listed checked in at the pitch or was confirmed by the host.");
    for (const copy of ["Confirmed", "Likely", "Coming", "awaiting approval", "Guests pending", "—"]) {
      expect(html).not.toContain(copy);
    }
    for (const player of match.players) expect(html).toContain(player.displayName);
  });

  it("labels an unfinished attendance record as confirmed instead of claiming everyone played", async () => {
    const match = { ...await createMockApi().getPublicMatch("match-on"), status: "completed" as const };
    const html = renderToStaticMarkup(<PublicMatchView match={match} />);
    expect(html).toContain("Confirmed ·");
    expect(html).not.toContain("Coming ·");
    expect(html).not.toContain("Likely");
    expect(html).toContain("Attendance is still being confirmed.");
  });

  for (const slug of ["friday-fill", "match-on", "need-two"] as const) {
    it(`renders public-only content for ${slug}`, async () => {
      const match = await createMockApi().getPublicMatch(slug);
      const html = renderToStaticMarkup(<PublicMatchView match={match} />);
      expect(html).toContain(match.venueName);
      expect(html).toContain("Confirmed");
      expect(html).not.toContain("snapHandle");
      expect(html).not.toContain("hostId");
      expect(html).not.toContain("viewer");
    });
  }

  /**
   * Owner, 2026-10-05. In Safari or Chrome the page's own https address never reaches the app (iOS
   * keeps same-site links in the browser), so a normal browser gets the scheme, as the squad page does.
   */
  it("opens the referenced match in the app from a normal browser", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const html = renderToStaticMarkup(<PublicMatchView match={match} />);

    expect(html).toContain(`href="realballers://m/${match.slug}"`);
    expect(html).not.toContain(`href="${publicMatchUrl(match.slug)}"`);
  });

  it("renders a final result fact and nothing when no public result exists", async () => {
    const open = await createMockApi().getPublicMatch("match-on");
    const match = {
      ...open,
      guestSquadChoices: [
        { id: "home", name: "Calvin FC" },
        { id: "away", name: "Riverside" },
      ],
      result: { status: "final" as const, outcome: "home_win" as const, homeScore: 3, awayScore: 2 },
    };

    expect(publicFinalResultCopy(match)).toBe("Calvin FC 3–2 Riverside");
    const finalHtml = renderToStaticMarkup(<PublicMatchView match={match} />);
    expect(finalHtml).toContain("Final result");
    expect(finalHtml).toContain("Calvin FC 3–2 Riverside");

    const hiddenHtml = renderToStaticMarkup(<PublicMatchView match={{ ...match, result: null }} />);
    expect(hiddenHtml).not.toContain("Final result");
    expect(hiddenHtml).not.toContain("Calvin FC 3–2 Riverside");

    expect(publicFinalResultCopy({ ...match, result: {
      status: "final", outcome: null, forfeitedSide: "both", homeScore: null, awayScore: null,
    } })).toBe("Both squads forfeited");
    expect(publicFinalResultCopy({ ...match, result: {
      status: "final", outcome: "away_win", forfeitedSide: "home", homeScore: null, awayScore: null,
    } })).toBe("Riverside won by walkover");
    expect(publicFinalResultCopy({ ...match, result: {
      status: "final", outcome: "home_win", forfeitedSide: "away", homeScore: null, awayScore: null,
    } })).toBe("Calvin FC won by walkover");
  });

  // CV-92. The custom scheme (`realballers://m/slug`) is what sandboxed in-app browsers
  // block on principle — this pins the regression directly rather than only asserting
  // what the href should be, since a href that happens to equal the right string by luck
  // would pass the positive assertion above too.
  /** Owner, 2026-10-05: the same button as the squad invitation, Snapchat's in-app browser included. */
  it("opens the app through the scheme inside an in-app browser too", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const html = renderToStaticMarkup(<PublicMatchView match={match} inAppBrowser="snapchat" />);

    expect(html).toContain(`href="realballers://m/${match.slug}"`);
    expect(html).not.toContain(`href="${publicMatchUrl(match.slug)}"`);
  });

  it("shows the in-app-browser way out only when asked to", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const withoutBanner = renderToStaticMarkup(<PublicMatchView match={match} />);
    const snapchat = renderToStaticMarkup(<PublicMatchView match={match} inAppBrowser="snapchat" />);
    const other = renderToStaticMarkup(<PublicMatchView match={match} inAppBrowser="other" />);

    expect(withoutBanner).not.toContain('data-handoff-icon="open-in-browser"');
    expect(snapchat).toContain('data-handoff-icon="open-in-browser"');
    expect(snapchat).toContain("If that doesn&#x27;t open the app,");
    expect(snapchat).not.toContain("can&#x27;t open apps");
    expect(other).toContain('data-handoff-icon="open-in-browser"');
  });

  /** Owner, 2026-10-05: make Snapchat's own open-in-browser button impossible to miss. */
  it("points an arrow at Snapchat's toolbar button, and only in Snapchat", async () => {
    const match = await createMockApi().getPublicMatch("match-on");

    expect(renderToStaticMarkup(<PublicMatchView match={match} inAppBrowser="snapchat" />))
      .toContain('data-handoff-arrow="snapchat"');
    expect(renderToStaticMarkup(<PublicMatchView match={match} inAppBrowser="other" />))
      .not.toContain("data-handoff-arrow");
    expect(renderToStaticMarkup(<PublicMatchView match={match} />)).not.toContain("data-handoff-arrow");
  });

  /** Owner, 2026-10-06: Snapchat sometimes does open the app, so the button comes first. */
  it("offers the app button first, then the way out, in an in-app browser", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const html = renderToStaticMarkup(<PublicMatchView match={match} inAppBrowser="snapchat" />);

    expect(html.indexOf(">Open in Ballers HQ<")).toBeLessThan(html.indexOf("If that doesn&#x27;t open the app,"));
    expect(html).toContain(`href="realballers://m/${match.slug}"`);
    expect(html).toContain("then tap <span class=\"font-semibold\">Open in Ballers HQ</span> there.");
  });

  it("does not fold a pending guest into confirmed", async () => {
    const match = await createMockApi().getPublicMatch("friday-fill");
    const html = renderToStaticMarkup(<PublicMatchView match={match} />);

    // Asserted through the accessible name rather than the markup shape. The previous
    // version pinned `>6</p>`, which broke the moment the counts became a <dl> — and
    // because this file never ran, the CV-1 redesign broke it silently. The product
    // invariant is what matters: the two figures must stay distinguishable, and the
    // confirmed count must never absorb the guest.
    expect(match.counts.guestsPending).toBeGreaterThan(0);
    expect(html).toContain(
      `aria-label="${match.counts.confirmed} of ${match.minPlayers} places filled"`,
    );
    expect(html).toContain("Guests pending");
    expect(html).toContain("Not counted as confirmed until the host approves them.");

    // The fused number is the specific thing that must not appear anywhere.
    const fused = match.counts.confirmed + match.counts.guestsPending;
    expect(html).not.toContain(`>${fused}</dd>`);
  });
});

describe("guest action placement", () => {
  // Regression guard. The guest form used to be rendered as a *sibling* of this
  // component, which put the only action a visitor without the app can take outside the
  // `main` landmark — on the page whose entire premise is that its readers do not have
  // the app. Nothing asserted where it landed, so it went unnoticed through a full
  // layout pass and a review.
  it("renders the guest action inside the main landmark", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const html = renderToStaticMarkup(
      <PublicMatchView match={match} guestAction={<p>guest-slot-marker</p>} />,
    );

    const mainStart = html.indexOf("<main");
    const mainEnd = html.indexOf("</main>");
    const slot = html.indexOf("guest-slot-marker");

    expect(mainStart).toBeGreaterThanOrEqual(0);
    expect(slot).toBeGreaterThan(mainStart);
    expect(slot).toBeLessThan(mainEnd);
  });

  it("puts the guest action above the roster, not after it", async () => {
    const match = await createMockApi().getPublicMatch("match-on");
    const html = renderToStaticMarkup(
      <PublicMatchView match={match} guestAction={<p>guest-slot-marker</p>} />,
    );

    // Question 4 before question 5: a stranger decides whether they can get in before
    // being shown who else is coming.
    expect(html.indexOf("guest-slot-marker")).toBeLessThan(html.indexOf("Coming"));
  });

  /**
   * **CN-B1. A shared link outlives the match, so this page has to survive its own subject.**
   *
   * `friday-fill` is the fixture with an unclaimed required ball, so `publicRoleBlocker` returns
   * *"ball required before lock"* on it — which is exactly the sentence that must not survive
   * into a status where locking is no longer possible.
   *
   * **The open case is asserted first and deliberately.** A gate is two failures, not one: it can
   * fail to hide, and it can hide too much. Without the open case a `stillOpen` hardcoded to
   * `false` would pass every assertion below it.
   */
  it("still shows lock progress and the blocker while the match is open", async () => {
    const match = await createMockApi().getPublicMatch("friday-fill");
    const html = renderToStaticMarkup(<PublicMatchView match={match} />);

    expect(html).toContain("places filled");
    expect(html).toContain("required before lock");
  });

  for (const status of ["cancelled", "completed", "settled"] as const) {
    it(`stops describing what a ${status} match still needs`, async () => {
      const open = await createMockApi().getPublicMatch("friday-fill");
      const match = { ...open, status };

      const html = renderToStaticMarkup(<PublicMatchView match={match} />);

      // The requirement is the worse of the two: an obligation, in the present tense, for an
      // event that can never lock again.
      expect(html).not.toContain("required before lock");
      // And the meter frames a settled fact as an open question.
      expect(html).not.toContain("places filled");
    });
  }

  it("keeps the roster on a finished match, because that is the record", async () => {
    const open = await createMockApi().getPublicMatch("friday-fill");
    const match = { ...open, status: "completed" as const };

    const html = renderToStaticMarkup(<PublicMatchView match={match} />);

    // With no attendance evidence, preserve the list under its honest confirmed label.
    expect(html).toContain("Confirmed ·");
    expect(html).toContain(open.players[0]?.displayName ?? "");
  });
});
