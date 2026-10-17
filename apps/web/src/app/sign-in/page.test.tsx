import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SignInPage from "./page";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  redirect: vi.fn((destination: string): never => { throw new Error(`redirect:${destination}`); }),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/auth/google-sign-in-button", () => ({
  GoogleSignInButton: () => <button>Continue with Google</button>,
}));

beforeEach(() => { vi.clearAllMocks(); });

describe("SignInPage", () => {
  it("sends an existing session to the actual web app", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "signed-in-player" } });
    await expect(SignInPage()).rejects.toThrow("redirect:/app");
    expect(mocks.redirect).toHaveBeenCalledWith("/app");
  });

  it("still offers Google sign-in to a signed-out visitor", async () => {
    mocks.getSession.mockResolvedValue(null);
    const html = renderToStaticMarkup(await SignInPage());
    expect(html).toContain("Continue with Google");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});
