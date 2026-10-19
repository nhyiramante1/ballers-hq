"use client";

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { routes, type MatchDetail, type SquadMember } from '@campus-ball/shared/contract';
import { Button } from '@/components/ui/button';

type Member = Pick<SquadMember['player'], 'id' | 'displayName'>;

export function AddPlayerControls({ match }: { match: MatchDetail }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState(match.viewer.viewerSquadId ?? match.squad.id);
  const [members, setMembers] = useState<Member[]>([]);
  const writing = useRef(false);
  const sides = [match.squad, match.awaySquad].filter(squad => squad != null &&
    (match.viewer.viewerSquadId == null || squad.id === match.viewer.viewerSquadId));

  useEffect(() => {
    if (!open) return;
    let active = true;
    setMembers([]);
    setError(null);
    void fetch(routes.squadMembers(side)).then(async response => {
      if (!response.ok) throw new Error('Could not load squad members');
      return response.json() as Promise<SquadMember[]>;
    }).then(data => {
      if (active) setMembers(data.map(member => member.player));
    }).catch(() => {
      if (active) setError('Could not load squad members. Close and reopen to retry.');
    });
    return () => { active = false; };
  }, [open, side]);

  async function add(input: { userId?: string; name?: string }) {
    if (writing.current) return;
    writing.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(routes.addPlayer(match.id), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...input, ...(match.awaySquad ? { squadId: side } : {}) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message ?? 'Could not add this player');
      }
      setName('');
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add this player');
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  if (!match.viewer.canAddPlayer) return null;
  // After full time the people added played; before it they are joining the game (owner, 2026-10-19).
  const addLabel = match.status === 'completed' || match.status === 'settled' ? 'Add someone who played' : 'Add someone to this game';
  if (!open) return <Button variant="secondary" onClick={() => setOpen(true)}>{addLabel}</Button>;
  const matches = name.trim() ? members.filter(member =>
    member.displayName.toLocaleLowerCase().includes(name.trim().toLocaleLowerCase())).slice(0, 10) : [];
  return (
    <section aria-label="Add a player" className="flex flex-col gap-3 rounded-xl border border-border p-4">
      <h2 className="font-semibold">{addLabel}</h2>
      {sides.length > 1 && <label>Squad
        <select aria-label="Player squad" value={side} onChange={event => setSide(event.target.value)} disabled={pending}
          className="ml-2 border border-border bg-background p-2">
          {sides.map(squad => <option key={squad!.id} value={squad!.id}>{squad!.name}</option>)}
        </select>
      </label>}
      <label>Name
        <input aria-label="Find squad member or add guest" value={name} onChange={event => setName(event.target.value)} disabled={pending}
          className="ml-2 max-w-full rounded-xl border border-border bg-background p-2" />
      </label>
      {matches.map(member => <Button key={member.id} variant="secondary" disabled={pending}
        onClick={() => void add({ userId: member.id })}>Add {member.displayName} from squad</Button>)}
      <Button disabled={pending || name.trim().length < 2} onClick={() => void add({ name: name.trim() })}>
        {pending ? 'Adding…' : 'Add as guest'}
      </Button>
      <Button variant="ghost" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
      {error && <p role="alert" className="text-warning">{error}</p>}
    </section>
  );
}
