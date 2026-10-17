import { describe, expect, it, vi } from "vitest";

import { GoogleSignInButton } from "./google-sign-in-button";

const social = vi.hoisted(() => vi.fn(async () => ({ error: null })));

vi.mock("@/lib/auth-client", () => ({ signIn: { social } }));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => [initial, vi.fn()],
}));

describe("GoogleSignInButton destination", () => {
  it("lands ordinary sign-in in the actual web app", async () => {
    const button = GoogleSignInButton({}).props.children[0];
    await button.props.onClick();
    expect(social).toHaveBeenLastCalledWith({ provider: "google", callbackURL: "/app" });
  });

  it("preserves an explicit shared-link destination", async () => {
    const callbackURL = "/app/m/friday-kickabout?from=share";
    const button = GoogleSignInButton({ callbackURL }).props.children[0];
    await button.props.onClick();
    expect(social).toHaveBeenLastCalledWith({ provider: "google", callbackURL });
  });
});
