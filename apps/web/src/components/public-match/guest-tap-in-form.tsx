"use client";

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
  const [errors, setErrors] = useState<GuestFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successCounts, setSuccessCounts] = useState({
    confirmed: match.counts.confirmed,
    guestsPending: match.counts.guestsPending,
  });
  const guard = useRef(createSubmissionGuard());

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: GuestTapInInput = { name, snapHandle };
    const nextErrors = validateGuestTapIn(input);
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

  if (success) {
    return (
      <section aria-live="polite" className="flex flex-col gap-3 rounded-xl border border-divider p-5">
        <h2 className="text-xl font-bold">Tap-in sent</h2>
        <p>You are pending host approval. Tapping in does not guarantee a place.</p>
        <p className="text-sm text-foreground-muted">
          {successCounts.confirmed} confirmed · {successCounts.guestsPending} {successCounts.guestsPending === 1 ? "guest" : "guests"} pending
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-divider p-5">
      <div>
        <h2 className="text-xl font-bold">Tap in as a guest</h2>
        <p className="text-sm text-foreground-muted">The host must approve you before you count as confirmed.</p>
      </div>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Name
          <input className="rounded-lg border border-divider bg-surface px-3 py-2" value={name} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "guest-name-error" : undefined} />
          {errors.name ? <span id="guest-name-error" className="text-sm text-warning">{errors.name}</span> : null}
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Snap handle
          <input className="rounded-lg border border-divider bg-surface px-3 py-2" value={snapHandle} onChange={(event) => setSnapHandle(event.target.value)} aria-invalid={Boolean(errors.snapHandle)} aria-describedby={errors.snapHandle ? "guest-snap-error" : undefined} />
          {errors.snapHandle ? <span id="guest-snap-error" className="text-sm text-warning">{errors.snapHandle}</span> : null}
        </label>
        {serverError ? <p role="alert" className="text-sm text-warning">{serverError}</p> : null}
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Tap in"}</Button>
      </form>
    </section>
  );
}
