"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth-client";

/**
 * The whole point of this component: before it existed, reaching the authenticated app
 * meant pasting a `fetch` into a devtools console. It does exactly what that snippet did.
 *
 * `pending` stays true through the success path on purpose. The happy path ends in a
 * full-page navigation to Google, so re-enabling the button would only ever flash it
 * live again for the instant before the page is replaced — and a second click in that
 * window starts a competing OAuth flow whose `state` cookie overwrites the first.
 */
export function GoogleSignInButton({ callbackURL = "/app" }: { callbackURL?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <Button
        size="lg"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const { error: signInError } = await signIn.social({ provider: "google", callbackURL });
          if (signInError) {
            // Only reachable when the redirect never happens, so clearing `pending`
            // here does not contradict the note above.
            setError(signInError.message ?? "Sign-in could not be started. Try again.");
            setPending(false);
          }
        }}
      >
        {pending ? "Opening Google…" : "Continue with Google"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
