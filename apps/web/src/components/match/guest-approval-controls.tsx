"use client";

import { routes } from "@campus-ball/shared/contract";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

type GuestDecision = "approve" | "reject";

/** A narrow client island: authority comes from MatchDetail; the server repeats it on write. */
export function GuestApprovalControls({
  matchId,
  playerId,
  displayName,
  submit = submitGuestDecision,
}: {
  matchId: string;
  playerId: string;
  displayName: string;
  submit?: (matchId: string, playerId: string, decision: GuestDecision) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<GuestDecision | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: GuestDecision) {
    setError(null);
    setPending(decision);
    try {
      await submit(matchId, playerId, decision);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not ${decision} this guest.`);
    } finally {
      setPending(null);
    }
  }

  return (
    <span className="flex flex-wrap items-center justify-end gap-2">
      {error && <span className="w-full text-right text-xs text-warning">{error}</span>}
      <Button
        variant="secondary"
        aria-label={`Approve ${displayName}`}
        disabled={pending !== null}
        onClick={() => void decide("approve")}
      >
        {pending === "approve" ? "Approving." : "Approve"}
      </Button>
      <Button
        variant="danger"
        aria-label={`Reject ${displayName}`}
        disabled={pending !== null}
        onClick={() => void decide("reject")}
      >
        {pending === "reject" ? "Rejecting." : "Reject"}
      </Button>
    </span>
  );
}

export async function submitGuestDecision(
  matchId: string,
  playerId: string,
  decision: GuestDecision,
): Promise<void> {
  const path = decision === "approve"
    ? routes.approveGuest(encodeURIComponent(matchId), encodeURIComponent(playerId))
    : routes.rejectGuest(encodeURIComponent(matchId), encodeURIComponent(playerId));
  const response = await fetch(path, {
    method: decision === "approve" ? "POST" : "DELETE",
    headers: { "content-type": "application/json" },
    ...(decision === "approve" ? { body: "{}" } : {}),
  });
  if (!response.ok) {
    const body: { message?: string } | null = await response.json().catch(() => null);
    throw new Error(body?.message ?? `Could not ${decision} this guest.`);
  }
}
