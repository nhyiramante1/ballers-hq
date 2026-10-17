"use client";

import { POSITION, type Position } from "@campus-ball/shared";
import type { GuestTapInInput, PublicMatch } from "@campus-ball/shared/contract";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  createSubmissionGuard,
  guestSuccessCounts,
  guestErrorCopy,
  submitGuestTapIn,
  validateGuestTapIn,
  type GuestFieldErrors,
  type GuestSubmit,
} from "@/view-models/guest-tap-in";

export function GuestTapInForm({
  match,
  submit,
}: {
  match: PublicMatch;
  submit?: GuestSubmit;
}) {
  const [name, setName] = useState("");
  const [snapHandle, setSnapHandle] = useState("");
  const [jerseyNo, setJerseyNo] = useState("");
  const [preferredPosition, setPreferredPosition] = useState<Position | "">("");
  const [squadId, setSquadId] = useState("");
  const [errors, setErrors] = useState<GuestFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successCounts, setSuccessCounts] = useState({
    confirmed: match.counts.confirmed,
    guestsPending: match.counts.guestsPending,
  });
  const guard = useRef(createSubmissionGuard());
  const squadChoices = match.guestSquadChoices ?? [];
  const needsSquadChoice = squadChoices.length > 1;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: GuestTapInInput = {
      name,
      ...(needsSquadChoice ? { squadId } : squadChoices[0] ? { squadId: squadChoices[0].id } : {}),
      ...(snapHandle.trim() ? { snapHandle } : {}),
      ...(jerseyNo.trim() ? { jerseyNo: Number(jerseyNo) } : {}),
      ...(preferredPosition ? { preferredPosition } : {}),
    };
    const nextErrors = validateGuestTapIn(input);
    if (needsSquadChoice && !squadChoices.some((squad) => squad.id === squadId)) {
      nextErrors.squadId = "Choose which squad you are tapping in for.";
    }
    setErrors(nextErrors);
    setServerError(null);
    if (Object.keys(nextErrors).length > 0) return;

    await guard.current(async () => {
      setPending(true);
      try {
        const updated = await submitGuestTapIn(match.slug, input, submit);
        // Confirmed is deliberately retained from the server-rendered public match.
        // A guest remains pending until the host approves them.
        setSuccessCounts(guestSuccessCounts(match, updated));
        setSuccess(true);
      } catch (cause) {
        setServerError(guestErrorCopy(cause));
      } finally {
        setPending(false);
      }
    });
  }

  // Neither state is a bordered card. Inside the poster column a boxed section reads as
  // a separate widget bolted onto the page, and DESIGN_DIRECTION rules out boxing every
  // section; the hairline above and the caps label are the same grammar the roster uses,
  // so this reads as part of the poster rather than an appendix to it.
  if (success) {
    return (
      <section aria-live="polite" className="mt-8 flex flex-col gap-2 border-t border-divider pt-8">
        <h2 className="label-caps">Tap-in sent</h2>
        <p className="text-lg">You are pending host approval. Tapping in does not guarantee a place.</p>
        {/* Confirmed is unchanged on purpose and stays beside the pending figure: a
            guest who has just tapped in must be able to see that they did not move the
            confirmed number. That is the whole promise of the count. */}
        <p className="text-sm text-foreground-muted">
          {successCounts.confirmed} confirmed · {successCounts.guestsPending} {successCounts.guestsPending === 1 ? "guest" : "guests"} pending
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8 flex flex-col gap-4 border-t border-divider pt-8">
      <div className="flex flex-col gap-1">
        <h2 className="label-caps">Not on the app?</h2>
        <p className="text-lg text-foreground">Tap in as a guest.</p>
        <p className="text-sm text-foreground-muted">
          The host must approve you before you count as confirmed. {needsSquadChoice
            ? "Your name and squad are required."
            : "Only your name is required."}
        </p>
      </div>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        {needsSquadChoice ? (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Your squad
            <select
              className="min-h-12 rounded-lg border border-border bg-panel px-3 py-2"
              value={squadId}
              onChange={(event) => setSquadId(event.target.value)}
              required
              aria-invalid={Boolean(errors.squadId)}
              aria-describedby={errors.squadId ? "guest-squad-error" : undefined}
            >
              <option value="">Choose your squad</option>
              {squadChoices.map((squad) => (
                <option key={squad.id} value={squad.id}>{squad.name}</option>
              ))}
            </select>
            {errors.squadId ? <span id="guest-squad-error" className="text-sm text-warning">{errors.squadId}</span> : null}
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Name
          <input className="min-h-12 rounded-lg border border-border bg-panel px-3 py-2" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "guest-name-error" : undefined} />
          {errors.name ? <span id="guest-name-error" className="text-sm text-warning">{errors.name}</span> : null}
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Snap handle <span className="font-normal text-foreground-muted">(optional)</span>
          {/* A handle is an identifier, and iOS will capitalise and autocorrect it into
              something that does not exist unless told not to. This is the primary input
              path for the whole guest flow — typed on a phone, from Snapchat. */}
          <input className="min-h-12 rounded-lg border border-border bg-panel px-3 py-2" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={snapHandle} onChange={(event) => setSnapHandle(event.target.value)} aria-invalid={Boolean(errors.snapHandle)} aria-describedby={errors.snapHandle ? "guest-snap-error" : undefined} />
          {errors.snapHandle ? <span id="guest-snap-error" className="text-sm text-warning">{errors.snapHandle}</span> : null}
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Shirt number <span className="font-normal text-foreground-muted">(optional)</span>
          <input
            className="min-h-12 rounded-lg border border-border bg-panel px-3 py-2"
            inputMode="numeric"
            pattern="[0-9]*"
            value={jerseyNo}
            onChange={(event) => setJerseyNo(event.target.value)}
            aria-invalid={Boolean(errors.jerseyNo)}
            aria-describedby={errors.jerseyNo ? "guest-jersey-error" : undefined}
          />
          {errors.jerseyNo ? <span id="guest-jersey-error" className="text-sm text-warning">Use a whole number from 1 to 99.</span> : null}
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Preferred position <span className="font-normal text-foreground-muted">(optional)</span>
          <select
            className="min-h-12 rounded-lg border border-border bg-panel px-3 py-2"
            value={preferredPosition}
            onChange={(event) => setPreferredPosition(event.target.value as Position | "")}
          >
            <option value="">No position preference</option>
            {POSITION.map((position) => (
              <option key={position} value={position}>{positionLabel[position]}</option>
            ))}
          </select>
        </label>
        {serverError ? <p role="alert" className="text-sm text-warning">{serverError}</p> : null}
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Tap in"}</Button>
      </form>
    </section>
  );
}

const positionLabel: Record<Position, string> = {
  gk: "Goalkeeper",
  def: "Defender",
  mid: "Midfielder",
  fwd: "Forward",
};
