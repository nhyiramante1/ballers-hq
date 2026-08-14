import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SessionNavView } from "./session-nav";

/** Stands in for the real Client Component, which needs a router this renderer has not got. */
const signOutStub = <button type="button">Sign out</button>;

describe("SessionNavView", () => {
  it("links to the sign-in page when signed out", () => {
    const html = renderToStaticMarkup(
      <SessionNavView summary={{ signedIn: false, actionLabel: "Sign in" }} signOut={signOutStub} />,
    );
    expect(html).toContain('href="/sign-in"');
    expect(html).toContain("Sign in");
  });

  it("shows who you are signed in as", () => {
    const html = renderToStaticMarkup(
      <SessionNavView
        summary={{ signedIn: true, displayName: "Nhyira", email: "player@calvin.edu", avatarUrl: null, actionLabel: "Sign out" }}
        signOut={signOutStub}
      />,
    );
    expect(html).toContain("Nhyira");
    expect(html).toContain("player@calvin.edu");
  });

  it("does not offer sign-in while signed in", () => {
    // The failure this catches is a header rendering both states at once, which reads
    // as "your session is broken" on the one surface whose job is to say who you are.
    const html = renderToStaticMarkup(
      <SessionNavView
        summary={{ signedIn: true, displayName: "Nhyira", email: "player@calvin.edu", avatarUrl: null, actionLabel: "Sign out" }}
        signOut={signOutStub}
      />,
    );
    expect(html).not.toContain('href="/sign-in"');
  });

  it("shows the provider photo when there is one", () => {
    const html = renderToStaticMarkup(
      <SessionNavView
        summary={{ signedIn: true, displayName: "Nhyira", email: "player@calvin.edu", avatarUrl: "https://lh3.example/photo", actionLabel: "Sign out" }}
        signOut={signOutStub}
      />,
    );
    expect(html).toContain("https://lh3.example/photo");
  });

  it("falls back to initials when the provider gave no photo", () => {
    // The common case even for signed-in accounts: Apple usually supplies no picture.
    const html = renderToStaticMarkup(
      <SessionNavView
        summary={{ signedIn: true, displayName: "Nhyira Mante", email: "player@calvin.edu", avatarUrl: null, actionLabel: "Sign out" }}
        signOut={signOutStub}
      />,
    );
    expect(html).toContain("NM");
    expect(html).not.toContain("<img");
  });

  it("never renders an email while signed out", () => {
    // Signed-out markup is served to anyone, including from a shared link. A leak here
    // would be invisible on screen and visible in view-source.
    const html = renderToStaticMarkup(
      <SessionNavView summary={{ signedIn: false, actionLabel: "Sign in" }} signOut={signOutStub} />,
    );
    expect(html).not.toMatch(/@/);
  });
});
