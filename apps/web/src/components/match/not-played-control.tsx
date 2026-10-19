"use client";

import { NOT_PLAYED_UNDO_MS } from '@campus-ball/shared/history-visibility';
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { routes } from "@campus-ball/shared";
import { Button } from "@/components/ui/button";

export async function submitNotPlayed(matchId: string, undo: boolean): Promise<void> {
  const response = await fetch(routes.notPlayed(encodeURIComponent(matchId)), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ undo }),
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message = payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
      ? payload.message : "Could not update the match. Refresh and try again.";
    throw new Error(message);
  }
}

export function NotPlayedControl({ matchId, notPlayedAt, attendanceUnrecorded, canMarkNotPlayed, canUndoNotPlayed }: {
  matchId: string; notPlayedAt?: string | null; attendanceUnrecorded?: boolean;
  canMarkNotPlayed?: boolean; canUndoNotPlayed?: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!canUndoNotPlayed || !notPlayedAt) return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [canUndoNotPlayed, notPlayedAt]);
  const undo = canUndoNotPlayed === true && (!notPlayedAt || now.getTime() < Date.parse(notPlayedAt) + NOT_PLAYED_UNDO_MS);
  const allowed = undo || canMarkNotPlayed === true;
  useEffect(() => {
    if (confirming) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirming]);
  async function submit() {
    setPending(true);
    setError(null);
    try {
      await submitNotPlayed(matchId, undo);
      setConfirming(false);
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update the match"); }
    finally { setPending(false); }
  }
  return <section aria-label="Match played status" className="flex flex-col gap-3">
    {notPlayedAt && <p>This match didn’t happen. Attendance and results do not count.</p>}
    {attendanceUnrecorded && <p>No attendance recorded. Results stay hidden until someone is confirmed as having played.</p>}
    {allowed && <Button variant="secondary" disabled={pending} onClick={() => setConfirming(true)}>{undo ? "Undo not played" : "This match didn’t happen"}</Button>}
    <dialog ref={dialog} aria-labelledby="not-played-title" onCancel={() => setConfirming(false)}
      className="m-auto max-w-md rounded-2xl border border-border bg-panel p-6 text-foreground backdrop:bg-black/60">
      <h2 id="not-played-title" className="mb-3 text-xl font-semibold">{undo ? "Restore this match?" : "This match didn’t happen?"}</h2>
      <p>{undo ? "Restore its recorded attendance and results." : "Remove attendance penalties, ratings and results from this match. A match controller can undo this within 72 hours."}</p>
      <div className="mt-5 flex gap-3">
        <Button variant="secondary" disabled={pending} onClick={() => setConfirming(false)}>Keep as is</Button>
        <Button variant={undo ? "primary" : "danger"} disabled={pending} onClick={() => { void submit(); }}>{pending ? "Saving…" : "Confirm"}</Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </dialog>
    {error && <p role="alert">{error}</p>}
  </section>;
}
