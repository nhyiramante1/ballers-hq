"use client";

import { arrangedArrivalFromClock } from "@campus-ball/shared/arrivals";
import { routes } from "@campus-ball/shared/contract";
import type { MatchDetail, RsvpInput } from "@campus-ball/shared/contract";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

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

type RsvpControlsProps = {
  match: Pick<MatchDetail, "id" | "squad" | "awaySquad" | "opponentResponse"> & {
    kickoffAt?: string;
    arrangedArrivalAt?: string | null;
    viewer: Pick<MatchDetail["viewer"], "rsvp" | "sideSelectionNeeded" | "viewerSquadId">;
  };
  /** Injected in tests so the choice logic is assertable without a network. */
  submit?: (matchId: string, rsvp: RsvpInput['rsvp'], squadId?: string, arrangedArrivalAt?: string | null) => Promise<void>;
};

export function RsvpControls(props: RsvpControlsProps) {
  // Route refresh preserves client state; another match must not inherit a side choice.
  return <RsvpChoices key={props.match.id} {...props} />;
}

function RsvpChoices({ match, submit = defaultSubmit }: RsvpControlsProps) {
  const { id: matchId, viewer, squad, awaySquad } = match;
  const current = viewer.rsvp;
  const router = useRouter();
  const [pending, setPending] = useState<RsvpInput['rsvp'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosenSquadId, setChosenSquadId] = useState<string | null>(null);
  const [committedSquadId, setCommittedSquadId] = useState<string | null>(null);
  const [clock, setClock] = useState("");
  const eta = match.kickoffAt ? arrangedArrivalFromClock(match.kickoffAt, clock, squad.timezone) : null;
  const submitting = useRef(false);
  const sideNeeded = viewer.sideSelectionNeeded === true && viewer.viewerSquadId == null && awaySquad != null
    && match.opponentResponse?.status === "accepted";
  const fixedSquadId = viewer.viewerSquadId ?? committedSquadId;
  const selectedSquadId = fixedSquadId ?? chosenSquadId;
  const validSide = selectedSquadId === squad.id || (awaySquad != null && selectedSquadId === awaySquad.id);
  const fixedSquad = [squad, awaySquad].find((side) => side?.id === fixedSquadId);

  async function choose(rsvp: RsvpInput['rsvp'], arrangedArrivalAt?: string | null) {
    if (submitting.current) return;
    setError(null);
    if (sideNeeded && !validSide) {
      setError("Choose your squad before answering.");
      return;
    }
    const squadId = sideNeeded && selectedSquadId ? selectedSquadId : undefined;
    submitting.current = true;
    setPending(rsvp);
    try {
      await submit(matchId, rsvp, squadId, arrangedArrivalAt);
      if (squadId) setCommittedSquadId(squadId);
      router.refresh();
    } catch (cause) {
      // The server's message is more specific than anything this control could invent —
      // `rsvp_closed` and `match_full` both say something a person can act on.
      setError(cause instanceof Error ? cause.message : "Could not save your answer.");
    } finally {
      submitting.current = false;
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {sideNeeded && !fixedSquadId && awaySquad && (
        <fieldset disabled={pending !== null} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold text-foreground">Choose your squad</legend>
          <p className="text-sm text-foreground-muted">Your side cannot be changed for this match.</p>
          <div className="flex flex-wrap gap-2">
            {[squad, awaySquad].map((side) => (
              <label key={side.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm text-foreground">
                <input type="radio" name={`rsvp-side-${matchId}`} value={side.id}
                  checked={selectedSquadId === side.id}
                  onChange={() => { setChosenSquadId(side.id); setError(null); }} />
                {side.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {awaySquad && fixedSquad && (
        <p className="text-sm text-foreground-muted">Representing {fixedSquad.name}. Your side cannot be changed for this match.</p>
      )}
      {match.arrangedArrivalAt && <p className="text-sm text-foreground-muted">In, arriving ~{new Date(match.arrangedArrivalAt).toLocaleTimeString("en-US", {hour:"numeric",minute:"2-digit",timeZone:squad.timezone})}</p>}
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
              disabled={pending !== null || (sideNeeded && !validSide)}
              onClick={() => void choose(choice.value)}
            >
              {pending === choice.value ? "Saving…" : choice.label}
            </Button>
          );
        })}
      </div>
      {match.kickoffAt && Date.now() <= Date.parse(match.kickoffAt)-30*60_000 && <details className="text-sm text-foreground-muted">
        <summary className="cursor-pointer">Coming late</summary>
        <div className="mt-3 flex flex-col gap-3">
          <label>Arrival time ({squad.timezone})<input type="time" aria-label="Arranged arrival time" value={clock} onChange={event=>setClock(event.target.value)} className="ml-2 rounded-xl border border-border bg-background px-3 py-2" /></label>
          <p>Does not count toward the lock until you arrive. Declare at least 30 minutes before kickoff.</p>
          {match.arrangedArrivalAt && <Button variant="secondary" disabled={pending !== null} onClick={()=>void choose("in",null)}>Arriving on time instead</Button>}
          <Button disabled={pending !== null || !eta || (sideNeeded && !validSide)} onClick={()=>{if(eta)void choose('in',eta);}}>In, arriving ~{clock || '…'}</Button>
        </div>
      </details>}
      <p className="text-sm text-foreground-muted">
        {current === "waitlist"
          ? "You are on the waitlist. A place frees up and you are in."
          : current === "in" && match.arrangedArrivalAt ? "On the bench until you arrive." : CHOICES.find((choice) => choice.value === current)?.hint ?? "You have not answered yet."}
      </p>
      {error && <p role="alert" className="text-sm text-warning">{error}</p>}
    </div>
  );
}

export async function defaultSubmit(matchId: string, rsvp: RsvpInput['rsvp'], squadId?: string, arrangedArrivalAt?: string | null): Promise<void> {
  const response = await fetch(routes.rsvp(encodeURIComponent(matchId)), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ rsvp, ...(squadId ? { squadId } : {}), ...(arrangedArrivalAt !== undefined ? { arrangedArrivalAt } : {}) }),
  });
  if (!response.ok) {
    const body: { message?: string } | null = await response.json().catch(() => null);
    throw new Error(body?.message ?? "Could not save your answer.");
  }
}
