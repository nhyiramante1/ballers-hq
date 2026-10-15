import { APP_NAME } from "@campus-ball/shared/config";
import type { SquadSearchResult } from "@campus-ball/shared/contract";
import { describe, expect, it } from "vitest";

import { squadLinkMetadata } from "./squad-link-metadata";

const squad: SquadSearchResult = {
  id: "60000000-0000-4000-8000-000000000006",
  name: "Link United",
  handle: "link-united",
  memberCount: 7,
  crest: null,
};

describe("squad link metadata", () => {
  it("previews the invitation with the settled join title", () => {
    expect(squadLinkMetadata(squad)).toEqual({
      title: `Join Link United on ${APP_NAME}`,
      description: "7 members · Join Link United.",
      openGraph: {
        title: `Join Link United on ${APP_NAME}`,
        description: "7 members · Join Link United.",
      },
    });
  });

  it("uses one non-indexed preview for every closed lookup", () => {
    expect(squadLinkMetadata(null)).toEqual({
      title: "This squad link isn't open",
      description: `Open ${APP_NAME} to find a squad.`,
      robots: { index: false, follow: false },
    });
  });
});
