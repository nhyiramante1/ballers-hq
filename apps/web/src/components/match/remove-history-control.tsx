'use client';
import { canRemoveFromHistory } from '@campus-ball/shared/history-visibility';
import { routes } from '@campus-ball/shared/contract';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

export async function submitHistoryRemoval(matchId: string): Promise<void> {
  const response = await fetch(routes.removeFromHistory(encodeURIComponent(matchId)), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
      ? payload.message : 'Could not remove this match. Refresh and try again.');
  }
}
export function RemoveHistoryControl({ matchId, cancelled, hiddenAt, availableAt }: {
  matchId: string; cancelled: boolean; hiddenAt?: string | null; availableAt?: string | null;
}) {
  const router = useRouter();
  const [now, setNow] = useState(() => new Date());
  const [removed, setRemoved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!availableAt || hiddenAt || removed) return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [availableAt, hiddenAt, removed]);
  useEffect(() => {
    if (confirming) dialog.current?.showModal(); else dialog.current?.close();
  }, [confirming]);
  const allowed = canRemoveFromHistory({ cancelled, controller: availableAt != null,
    hiddenAt, availableAt: availableAt ?? null, now });
  async function remove() {
    setPending(true); setError(null);
    try { await submitHistoryRemoval(matchId); setConfirming(false); setRemoved(true); router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not remove this match.'); }
    finally { setPending(false); }
  }
  if (hiddenAt || removed) return <p className="text-foreground-muted">Removed from history. The match record is kept.</p>;
  if (!allowed) return null;
  return <section aria-label="Remove from history" className="flex flex-col gap-3">
    <Button variant="secondary" disabled={pending} onClick={() => setConfirming(true)}>Remove from history</Button>
    <dialog ref={dialog} aria-labelledby="remove-history-title" onCancel={event => { if (pending) event.preventDefault(); else setConfirming(false); }}
      className="m-auto max-w-md rounded-2xl border border-border bg-panel p-6 text-foreground backdrop:bg-black/60">
      <h2 id="remove-history-title" className="mb-3 text-xl font-semibold">Remove from history?</h2>
      <p>Hide this cancelled match from everyone’s Home, squad and player history. The match record is kept. This cannot be undone.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button variant="secondary" disabled={pending} onClick={() => setConfirming(false)}>Keep in history</Button>
        <Button variant="danger" disabled={pending} onClick={() => void remove()}>{pending ? 'Removing…' : 'Remove from history'}</Button>
      </div>
      {error && <p role="alert" className="text-warning">{error}</p>}
    </dialog>
    {error && <p role="alert" className="text-warning">{error}</p>}
  </section>;
}
