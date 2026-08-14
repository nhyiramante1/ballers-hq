import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { sessionSummary, type SessionSummary } from "@/lib/session-summary";
import type { Session } from "@/lib/auth";
import { SignOutButton } from "./sign-out-button";

/**
 * The header's account corner. Presentational and synchronous — it takes an already-read
 * session rather than reading one itself, so the caller decides where the dynamic access
 * happens.
 */
export function SessionNav({ session }: { session: Session | null }) {
  return <SessionNavView summary={sessionSummary(session)} signOut={<SignOutButton />} />;
}

/**
 * The sign-out control arrives as a slot rather than being rendered here, following the
 * same shape CV-3 used for the guest form. It is a Client Component calling `useRouter`,
 * so embedding it directly would make this whole component unrenderable outside a Next
 * router — and the things worth asserting about a header (that it never shows both
 * states, that it never leaks an email while signed out) are exactly the things that go
 * untested when a component can only be exercised in a browser.
 */
export function SessionNavView({
  summary,
  signOut,
}: {
  summary: SessionSummary;
  signOut: ReactNode;
}) {
  if (!summary.signedIn) {
    // A plain anchor rather than `next/link`, for two reasons that happen to agree.
    // Every crossing of this boundary changes the session, and the pages either side
    // render it on the server — a client-side transition would carry stale session
    // state across, and prefetching `/sign-in` only prefetches a route that redirects
    // whenever it would matter. It also keeps this component renderable without a
    // router, which is why it has tests at all.
    return (
      <a href="/sign-in">
        <Button variant="secondary" size="sm">
          {summary.actionLabel}
        </Button>
      </a>
    );
  }
  return (
    <div className="flex items-center gap-2.5">
      <Avatar
        displayName={summary.displayName}
        avatarUrl={summary.avatarUrl}
        size="sm"
        // The name is hidden below the `sm` breakpoint, so on a phone this circle is the
        // only thing saying who you are and has to announce itself.
        nameIsVisible={false}
      />
      {/* The email is the identity that matters for "am I on the right account?", but it
          is long and not what you want to read every time, so the name leads and the
          email is the accessible detail. */}
      <span className="hidden text-sm text-foreground-muted sm:inline" title={summary.email}>
        {summary.displayName}
      </span>
      {signOut}
    </div>
  );
}
