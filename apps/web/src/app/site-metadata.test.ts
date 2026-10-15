import { describe, expect, it } from "vitest";

import { SITE_PREVIEW_ALT, SITE_PREVIEW_IMAGE, siteMetadata } from "./site-metadata";

describe("site link-preview metadata", () => {
  it("publishes the 1200×630 site card to Open Graph", () => {
    expect(SITE_PREVIEW_IMAGE).toBe("/opengraph-image");
    expect(siteMetadata.openGraph).toMatchObject({
      type: "website",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
        },
      ],
    });
  });

  it("publishes the same large card to Twitter/X", () => {
    expect(siteMetadata.twitter).toMatchObject({
      card: "summary_large_image",
      images: ["/opengraph-image"],
    });
  });

  it("keeps preview copy free of em dashes", () => {
    expect(SITE_PREVIEW_ALT).not.toContain("—");
    expect(JSON.stringify(siteMetadata)).not.toContain("—");
  });
});
