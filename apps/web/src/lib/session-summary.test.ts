import { describe, expect, it } from "vitest";

import { sessionSummary } from "./session-summary";
import type { Session } from "./auth";

/**
 * Only the fields `sessionSummary` reads. Casting the whole Better Auth `Session` shape
 * would mean maintaining a fixture for fields under test by nothing.
 */
function session(user: { name?: string | null; email: string }): Session {
  return { user, session: {} } as unknown as Session;
}

describe("sessionSummary", () => {
  it("offers sign-in when there is no session", () => {
    expect(sessionSummary(null)).toEqual({ signedIn: false, actionLabel: "Sign in" });
  });

  it("prefers the account name", () => {
    const summary = sessionSummary(session({ name: "Nhyira", email: "player@calvin.edu" }));
    expect(summary).toMatchObject({ signedIn: true, displayName: "Nhyira", actionLabel: "Sign out" });
  });

  it("falls back to the email local-part when the name is missing", () => {
    // `name` is nullable in the schema and Google does not guarantee it, so this is a
    // real account shape rather than a defensive hypothetical.
    expect(sessionSummary(session({ name: null, email: "player@calvin.edu" }))).toMatchObject({
      displayName: "player",
    });
  });

  it("falls back when the name is present but blank", () => {
    // The bug a `name ?? fallback` would ship: whitespace is not null, so the header
    // would render an empty label and look broken rather than falling back.
    expect(sessionSummary(session({ name: "   ", email: "player@calvin.edu" }))).toMatchObject({
      displayName: "player",
    });
  });

  it("never produces an empty display name", () => {
    for (const name of [null, undefined, "", "  ", "\t"]) {
      const summary = sessionSummary(session({ name, email: "player@calvin.edu" }));
      expect(summary.signedIn && summary.displayName.length).toBeGreaterThan(0);
    }
  });

  it("keeps the email intact even when it is used as the fallback", () => {
    // The email is the identity you check when you signed in with the wrong account,
    // so it must survive whatever the display name did.
    expect(sessionSummary(session({ name: null, email: "player@calvin.edu" }))).toMatchObject({
      email: "player@calvin.edu",
    });
  });
});
