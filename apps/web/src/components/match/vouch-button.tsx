"use client";

import { routes } from "@campus-ball/shared/contract";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Correcting an automatic no-show, from the browser — CV-35.
 *
 * **A client island of exactly one button**, following the seam `RsvpControls` established:
 * the record itself is a fact the server already knows, so it stays server-rendered, and
 * only the control that needs state ships to the browser. Rendering the whole section as a
 * client component would send the roster twice to make one button interactive.
 *
 * Posts to the same contract route the mobile client uses. `decideVouch` decides whether it
 * is allowed; this component decides nothing — it is rendered only for a row the shared
 * `attendanceReview` already marked `canVouch`.
 */
export function VouchButton({
  matchId,
  playerId,
  displayName,
  undo = false,
  submit = defaultSubmit,
}: {
  matchId: string;
  playerId: string;
  /** Named in the accessible label, because "They were there" alone is four identical buttons. */
  displayName: string;
  undo?: boolean;
  /** Injected in tests so the states are assertable without a network. */
  submit?: (matchId: string, playerId: string, undo: boolean) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function vouch() {
    setError(null);
    setPending(true);
    try {
      await submit(matchId, playerId, undo);
      // The server returns the corrected match; refreshing re-reads it rather than patching
      // a local copy, so the mark on screen is the one that was actually written.
      router.refresh();
    } catch (cause) {
      // The server's own message is more specific than anything this can invent:
      // `rsvp_closed` distinguishes a settled match from one still open to correction.
      setError(cause instanceof Error ? cause.message : "Could not vouch for this player.");
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="flex items-center gap-2">
      {error && <span className="text-xs text-warning">{error}</span>}
      <Button
        variant="secondary"
        aria-label={undo ? `Undo the vouch for ${displayName}` : `Vouch that ${displayName} was there`}
        disabled={pending}
        onClick={() => void vouch()}
      >
        {pending ? "Saving…" : undo ? "Undo vouch" : "They were there"}
      </Button>
    </span>
  );
}

async function defaultSubmit(matchId: string, playerId: string, undo: boolean): Promise<void> {
  const response = await fetch(
    routes.vouch(encodeURIComponent(matchId), encodeURIComponent(playerId)),
    undo
      ? { method: "DELETE" }
      : { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
  );
  if (!response.ok) {
    const body: { message?: string } | null = await response.json().catch(() => null);
    throw new Error(body?.message ?? "Could not vouch for this player.");
  }
}
