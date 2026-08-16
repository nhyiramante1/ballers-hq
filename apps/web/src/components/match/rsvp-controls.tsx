"use client";

import { routes } from "@campus-ball/shared/contract";
import type { MatchDetail, RsvpInput } from "@campus-ball/shared/contract";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Answering a ball from the browser.
 *
 * The control this whole route exists to provide. Before it, a signed-in member's only
 * actionable link went to the public poster, whose only action is a *guest* tap-in — so the
 * app offered them a shadow profile on an account they already had.
 *
 * Posts to the same contract route the mobile client uses. Nothing here re-derives what an
 * answer means: the server returns the updated match and the page is refreshed from it,
 * rather than this component patching a local copy and inventing a count.
 */
const CHOICES: { value: RsvpInput['rsvp']; label: string; hint: string }[] = [
  { value: "in", label: "I'm in", hint: "Counts toward the threshold" },
  { value: "conditional", label: "In if it locks", hint: "Counts, and converts when it locks" },
  { value: "out", label: "I'm out", hint: "Frees your place" },
];

export function RsvpControls({
  matchId,
  current,
  submit = defaultSubmit,
}: {
  matchId: string;
  /**
   * Wider than what can be chosen, deliberately. `waitlist` is a state the server
   * *assigns* when a match is full — it is never a button, but it is an answer the
   * viewer currently holds, so the control has to be able to say so rather than
   * rendering as though they had not answered at all.
   */
  current: MatchDetail['viewer']['rsvp'];
  /** Injected in tests so the choice logic is assertable without a network. */
  submit?: (matchId: string, rsvp: RsvpInput['rsvp']) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<RsvpInput['rsvp'] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(rsvp: RsvpInput['rsvp']) {
    setError(null);
    setPending(rsvp);
    try {
      await submit(matchId, rsvp);
      router.refresh();
    } catch (cause) {
      // The server's message is more specific than anything this control could invent —
      // `rsvp_closed` and `match_full` both say something a person can act on.
      setError(cause instanceof Error ? cause.message : "Could not save your answer.");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {CHOICES.map((choice) => {
          const selected = current === choice.value;
          return (
            <Button
              key={choice.value}
              variant={selected ? "primary" : "secondary"}
              // Selection is announced, not merely coloured. F-2 rejected an RSVP control
              // whose current answer was distinguishable only by colour, and this is the
              // same control on another surface.
              aria-pressed={selected}
              disabled={pending !== null}
              onClick={() => void choose(choice.value)}
            >
              {pending === choice.value ? "Saving…" : choice.label}
            </Button>
          );
        })}
      </div>
      <p className="text-sm text-foreground-muted">
        {current === "waitlist"
          ? "You are on the waitlist. A place frees up and you are in."
          : CHOICES.find((choice) => choice.value === current)?.hint ?? "You have not answered yet."}
      </p>
      {error && <p className="text-sm text-warning">{error}</p>}
    </div>
  );
}

async function defaultSubmit(matchId: string, rsvp: RsvpInput['rsvp']): Promise<void> {
  const response = await fetch(routes.rsvp(encodeURIComponent(matchId)), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ rsvp }),
  });
  if (!response.ok) {
    const body: { message?: string } | null = await response.json().catch(() => null);
    throw new Error(body?.message ?? "Could not save your answer.");
  }
}
