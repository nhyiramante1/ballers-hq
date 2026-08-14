"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth-client";

/**
 * `router.refresh()` rather than a client-side state flip: the session is read in Server
 * Components, so the server has to re-render for the header to stop showing a signed-out
 * user as signed in. Clearing local state alone would leave the two disagreeing until the
 * next full navigation.
 */
export function SignOutButton({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <Button
      variant="ghost"
      size={size}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await signOut();
        router.refresh();
        setPending(false);
      }}
    >
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}
