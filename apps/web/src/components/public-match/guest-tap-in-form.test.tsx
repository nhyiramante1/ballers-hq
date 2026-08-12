import { createMockApi } from "@campus-ball/shared/mock";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GuestTapInForm } from "./guest-tap-in-form";

describe("GuestTapInForm", () => {
  it("renders honest pending-approval copy and both required fields", async () => {
    const match = await createMockApi().getPublicMatch("friday-fill");
    const html = renderToStaticMarkup(<GuestTapInForm match={match} />);
    expect(html).toContain("Tap in as a guest");
    expect(html).toContain("host must approve");
    expect(html).toContain("Name");
    expect(html).toContain("Snap handle");
    expect(html).not.toContain("guaranteed");
  });
});
