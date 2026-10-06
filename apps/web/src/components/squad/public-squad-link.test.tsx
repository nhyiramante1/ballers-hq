import type { SquadSearchResult } from "@campus-ball/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ClosedSquadLink, PublicSquadLink } from "./public-squad-link";

const squad: SquadSearchResult = {
  id: "60000000-0000-4000-8000-000000000006",
  name: "Link United",
  handle: "link-united",
  memberCount: 7,
  crest: { id: "lion", primary: "crimson", secondary: "gold" },
};

describe("public squad link", () => {
  it("shows the safe squad facts, crest and both destinations", () => {
    const html = renderToStaticMarkup(
      <PublicSquadLink squad={squad} appStoreUrl="https://apps.apple.com/app/id123" />,
    );

    expect(html).toContain("Link United");
    expect(html).toContain("7 members");
    expect(html).toContain("/crest/lion-primary.webp");
    expect(html).toContain('href="realballers://s/link-united"');
    expect(html).toContain('href="https://apps.apple.com/app/id123"');
    expect(html).not.toContain(squad.id);
  });

  it("does not offer a store destination when it is not configured", () => {
    const html = renderToStaticMarkup(<PublicSquadLink squad={squad} appStoreUrl={null} />);

    expect(html).not.toContain("Get the app");
  });

  /** Owner, 2026-10-05: the same way out of Snapchat's browser as the match page, arrow included. */
  /** Owner, 2026-10-06: Snapchat sometimes does open the app, so the buttons come first. */
  it("offers the app button first, then the way out, and points at Snapchat's toolbar button", () => {
    const snapchat = renderToStaticMarkup(
      <PublicSquadLink squad={squad} appStoreUrl={null} inAppBrowser="snapchat" />,
    );
    const plain = renderToStaticMarkup(<PublicSquadLink squad={squad} appStoreUrl={null} />);

    expect(snapchat.indexOf(">Open in the app<")).toBeLessThan(snapchat.indexOf("If that doesn&#x27;t open the app,"));
    expect(snapchat).not.toContain("can&#x27;t open apps");
    expect(snapchat).toContain('data-handoff-arrow="snapchat"');
    expect(snapchat).toContain('href="realballers://s/link-united"');
    expect(snapchat).toContain('then tap <span class="font-semibold">Open in the app</span> there.');
    expect(plain).not.toContain('data-handoff-icon="open-in-browser"');
    expect(plain).not.toContain("data-handoff-arrow");
  });

  it("uses one closed message with no handle or squad facts", () => {
    const html = renderToStaticMarkup(<ClosedSquadLink />);

    expect(html).toContain("This squad link isn&#x27;t open");
    expect(html).not.toContain(squad.handle);
    expect(html).not.toContain(squad.name);
  });
});
