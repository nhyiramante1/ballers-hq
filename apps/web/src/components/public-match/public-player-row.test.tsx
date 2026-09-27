import type { PublicMatch } from "@campus-ball/shared/contract";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublicPlayerRow } from "./public-player-row";

type PublicPlayer = PublicMatch["players"][number];

function player(overrides: Partial<PublicPlayer> = {}): PublicPlayer {
  return {
    displayName: "Marcus Bell",
    avatarUrl: null,
    badge: "usually",
    isVerified: true,
    jerseyNo: null,
    preferredPosition: null,
    snapHandle: null,
    socialPlatform: "snapchat",
    ...overrides,
  };
}

/**
 * The owner's decision is "photos for members, initials for guests", and the thing worth
 * pinning is the guest half: this page is opened by whoever the shared link reached, so a
 * guest's row leaking an image would be a privacy regression rather than a visual one.
 */
describe("PublicPlayerRow", () => {
  it("labels a visible handle with its platform and omits a withheld one", () => {
    expect(renderToStaticMarkup(<PublicPlayerRow player={player({ snapHandle: "marcus" })} />))
      .toContain("Snapchat @marcus");
    expect(renderToStaticMarkup(<PublicPlayerRow player={player({
      snapHandle: "marcus", socialPlatform: "instagram",
    })} />)).toContain("Instagram @marcus");
    expect(renderToStaticMarkup(<PublicPlayerRow player={player({ snapHandle: null })} />))
      .not.toContain("@marcus");
  });

  it("shows a member's photo", () => {
    const html = renderToStaticMarkup(
      <PublicPlayerRow player={player({ avatarUrl: "https://example.test/marcus.jpg" })} />,
    );

    expect(html).toContain('src="https://example.test/marcus.jpg"');
  });

  it("shows initials rather than an image for a guest", () => {
    const html = renderToStaticMarkup(<PublicPlayerRow player={player({ avatarUrl: null })} />);

    // No image element at all, not merely an empty `src`. A broken <img> on this page is
    // the state most rows would be in — every guest and every fixture has a null avatar.
    expect(html).not.toContain("<img");
    expect(html).toContain("MB");
  });

  /**
   * `isVerified` is host approval of a tap-in, not membership, so it must not be what
   * decides whether a face appears — an approved guest is still accountless. Keying off it
   * would show photos to exactly the wrong set, and the null `avatarUrl` has to win.
   */
  it("does not show a photo for an approved guest who has no account", () => {
    const html = renderToStaticMarkup(
      <PublicPlayerRow player={player({ isVerified: true, avatarUrl: null })} />,
    );

    expect(html).not.toContain("<img");
  });

  it("shows optional guest shirt metadata without inventing it when absent", () => {
    const detailed = renderToStaticMarkup(
      <PublicPlayerRow player={player({ jerseyNo: 19, preferredPosition: "fwd" })} />,
    );
    const plain = renderToStaticMarkup(<PublicPlayerRow player={player()} />);

    expect(detailed).toContain("#19 · Forward");
    expect(plain).not.toContain("No position");
  });
});
