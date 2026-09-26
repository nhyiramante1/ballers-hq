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

  it("uses one closed message with no handle or squad facts", () => {
    const html = renderToStaticMarkup(<ClosedSquadLink />);

    expect(html).toContain("This squad link isn&#x27;t open");
    expect(html).not.toContain(squad.handle);
    expect(html).not.toContain(squad.name);
  });
});
