/**
 * What the header shows about who you are.
 *
 * Kept apart from `session.ts` because that module imports `auth.ts`, which asserts the
 * OAuth env at import time. Folding this in would mean a pure string decision could only
 * be tested by a process holding real provider credentials — and every consumer of the
 * rule would drag the Drizzle adapter in behind it. The type import below is erased, so
 * nothing here reaches the server instance at runtime.
 */

import type { Session } from "./auth";

export type SessionSummary =
  | { signedIn: false; actionLabel: string }
  | { signedIn: true; displayName: string; email: string; actionLabel: string };

export function sessionSummary(session: Session | null): SessionSummary {
  if (!session) return { signedIn: false, actionLabel: "Sign in" };
  const { name, email } = session.user;
  // `name` is nullable in the schema and Google does not guarantee it. Trimmed before
  // the check because whitespace is not null: a `name ?? fallback` would render a blank
  // label and look broken rather than falling back.
  const fallback = email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
  return {
    signedIn: true,
    displayName: name?.trim() ? name.trim() : fallback,
    email,
    actionLabel: "Sign out",
  };
}
