import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) =>
    <a href={href} {...rest}>{children as never}</a>,
}));

import AppAccessPage from "./page";

const originalAppStoreUrl = process.env.APP_STORE_URL;

afterEach(() => {
  if (originalAppStoreUrl === undefined) delete process.env.APP_STORE_URL;
  else process.env.APP_STORE_URL = originalAppStoreUrl;
});

describe("the public app access page", () => {
  it("offers the validated public App Store destination without beta-era promises", () => {
    process.env.APP_STORE_URL = "https://apps.apple.com/app/id6802320742";

    const html = renderToStaticMarkup(<AppAccessPage />);

    expect(html).toContain("Get Ballers HQ");
    expect(html).toContain('href="https://apps.apple.com/app/id6802320742"');
    expect(html).toContain("Download on the App Store");
    expect(html).not.toContain("TestFlight");
    expect(html).not.toContain("tester");
    expect(html).not.toContain("What is not finished");
  });

  it("falls back to support rather than rendering an unsafe store URL", () => {
    process.env.APP_STORE_URL = "javascript:alert(1)";

    const html = renderToStaticMarkup(<AppAccessPage />);

    expect(html).not.toContain("javascript:");
    expect(html).toContain('href="/support"');
    expect(html).toContain("Get help installing");
  });
});
