import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Home from "./page";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  loadHomeMatches: vi.fn(async () => { throw new Error("Root must not load the legacy match home"); }),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/home-matches", () => ({ loadHomeMatches: mocks.loadHomeMatches }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

beforeEach(() => { vi.clearAllMocks(); });

describe("marketing root", () => {
  it("keeps the signed-out marketing page and its web-app destination", async () => {
    mocks.getSession.mockResolvedValue(null);
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain("How I built this");
    expect(html).toContain("data-theme-toggle");
    expect(html).toContain('href="/app"');
    expect(html).not.toContain('aria-labelledby="signed-in-choices-title"');
    expect(html).not.toContain("Sign out");
    expect(mocks.loadHomeMatches).not.toHaveBeenCalled();
  });

  it("keeps marketing and gives signed-in visitors three real choices without loading legacy Home", async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: "player", name: "Marcus Hale", email: "marcus@example.com", image: null },
    });
    const html = renderToStaticMarkup(await Home());
    expect(html).toContain("How I built this");
    expect(html).toContain("data-theme-toggle");
    expect(html).toContain('aria-labelledby="signed-in-choices-title"');
    expect(html).toContain("Marcus Hale");
    expect(html).toContain("Sign out");
    const panel = html.slice(html.indexOf('<section aria-labelledby="signed-in-choices-title"'), html.indexOf('<section id="how-i-built-this"'));
    expect(panel.match(/<a /g)).toHaveLength(3);
    expect(panel).toContain('href="/app"');
    expect(panel).toContain('href="https://apps.apple.com/us/app/ballers-hq/id6802320742"');
    expect(panel).toContain('href="#how-i-built-this"');
    expect(html).toContain('id="how-i-built-this"');
    expect(html).not.toContain('href="/create"');
    expect(html).not.toContain('href="/squads"');
    expect(mocks.loadHomeMatches).not.toHaveBeenCalled();
  });
});
