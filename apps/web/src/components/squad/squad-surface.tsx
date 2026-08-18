"use client";

import { useState } from "react";
import type { Squad, SquadSearchResult } from "@campus-ball/shared/contract";
import { routes } from "@campus-ball/shared/contract";
import {
  canLeaveSquad,
  markJoined,
  orderMySquads,
  squadNameRefusal,
  type SquadSearchRow,
} from "@campus-ball/shared/squad";
import { Button } from "@/components/ui/button";

/**
 * Finding, joining and starting a squad on the web — CV-68.
 *
 * **The rules are imported, not restated.** `markJoined`, `squadNameRefusal` and `orderMySquads`
 * are the same functions the phone uses, moved into `@campus-ball/shared/squad` by this change
 * rather than copied into it. Two surfaces disagreeing about what a valid squad name is would be
 * CV-49 with different nouns.
 *
 * **The server rendered your squads already**, so this component starts with them rather than
 * fetching on mount — the first paint is correct and the list only moves when you change it.
 */
export function SquadSurface({ initialSquads }: { initialSquads: Squad[] }) {
  const [mine, setMine] = useState<Squad[]>(initialSquads);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SquadSearchRow[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [leftNotice, setLeftNotice] = useState<string | null>(null);

  async function refreshMine(): Promise<Squad[]> {
    const response = await fetch(routes.squads);
    if (!response.ok) throw new Error("could not load squads");
    const updated = orderMySquads((await response.json()) as Squad[]);
    setMine(updated);
    return updated;
  }

  /**
   * Searched on submit rather than per keystroke, as on mobile: a request per character hits a
   * table nobody has indexed for it, and debouncing would make this component own a timing rule
   * that nothing tests.
   */
  async function search(event: React.FormEvent) {
    event.preventDefault();
    const term = query.trim();
    if (term === "") return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(routes.searchSquads(term));
      if (!response.ok) throw new Error("search failed");
      setResults(markJoined((await response.json()) as SquadSearchResult[], mine));
    } catch {
      setError("Could not search squads.");
    } finally {
      setBusy(false);
    }
  }

  async function join(squadId: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(routes.joinSquad(squadId), { method: "POST" });
      if (!response.ok) throw new Error("join failed");
      // Both lists move, and the fresh list is awaited *before* the state update rather than
      // inside it: `setResults` takes a plain updater, so an `await` in there is a syntax error
      // and — worse if it had been allowed — would have made rendering wait on a fetch.
      const updated = await refreshMine();
      setResults((current) => markJoined(current, updated));
    } catch {
      setError("Could not join that squad.");
    } finally {
      setBusy(false);
    }
  }

  /**
   * Two clicks, because leaving can transfer or cancel somebody else's match —
   * `leaveSquadOutcomeSchema` exists to say which, and the person who caused it should be told.
   */
  async function leave(squadId: string) {
    if (leaving !== squadId) { setLeaving(squadId); setError(null); return; }
    setBusy(true);
    try {
      const response = await fetch(routes.leaveSquad(squadId), { method: "POST" });
      if (!response.ok) throw new Error("leave failed");
      const outcome = (await response.json()) as {
        transferred: { slug: string; newHostName: string }[];
        cancelled: { slug: string }[];
      };
      const moved = [
        ...outcome.transferred.map((e) => `${e.slug} now hosted by ${e.newHostName}`),
        ...outcome.cancelled.map((e) => `${e.slug} was cancelled`),
      ];
      setLeftNotice(moved.length === 0
        ? "You left. Nothing you were hosting needed moving."
        : `You left. ${moved.join(". ")}.`);
      setLeaving(null);
      await refreshMine();
    } catch {
      setError("Could not leave that squad.");
    } finally {
      setBusy(false);
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const refusal = squadNameRefusal(name);
    if (refusal) { setError(refusal); return; }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(routes.squads, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!response.ok) {
        // The server's own message, when it sent one — "A squad with that name already exists"
        // is more useful than anything this component could invent about a collision.
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? "create failed");
      }
      setName("");
      await refreshMine();
    } catch (caught) {
      setError(caught instanceof Error && caught.message !== "create failed"
        ? caught.message
        : "Could not create that squad.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {error ? <p role="status" className="text-sm text-warning">{error}</p> : null}
      {leftNotice ? <p role="status" className="text-sm text-foreground-muted">{leftNotice}</p> : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Your squads</h2>
        {mine.length === 0 ? (
          <p className="text-sm text-foreground-muted">You are not in a squad yet.</p>
        ) : mine.map((squad) => (
          <div key={squad.id} className="flex items-center justify-between rounded-xl border border-border bg-panel px-4 py-3">
            <span>{squad.name}</span>
            <div className="flex items-center gap-3">
              <span className="text-sm text-foreground-muted">
                {squad.memberCount} {squad.memberCount === 1 ? "member" : "members"}
              </span>
              {/* Hidden on the legacy squad via the same constant the server refuses on. */}
              {canLeaveSquad(squad) ? (
                <Button variant="secondary" disabled={busy} onClick={() => void leave(squad.id)}>
                  {leaving === squad.id ? "Click again to leave" : "Leave"}
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Find a squad</h2>
        <form onSubmit={search} className="flex gap-2">
          <input
            aria-label="Search squads"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Squad name"
            className="h-11 flex-1 rounded-xl border border-border bg-panel px-4 text-[0.9375rem] outline-none focus:border-primary"
          />
          <Button type="submit" variant="secondary" disabled={busy}>Search</Button>
        </form>
        {results.map((row) => (
          <div key={row.id} className="flex items-center justify-between rounded-xl border border-border bg-panel px-4 py-3">
            <div>
              <p>{row.name}</p>
              <p className="text-sm text-foreground-muted">
                {row.memberCount} {row.memberCount === 1 ? "member" : "members"}
              </p>
            </div>
            {row.joined
              ? <span className="text-sm text-foreground-muted">Joined</span>
              : <Button variant="secondary" disabled={busy} onClick={() => void join(row.id)}>Join</Button>}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Start a squad</h2>
        <form onSubmit={create} className="flex gap-2">
          <input
            aria-label="New squad name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mandem FC"
            className="h-11 flex-1 rounded-xl border border-border bg-panel px-4 text-[0.9375rem] outline-none focus:border-primary"
          />
          <Button type="submit" disabled={busy}>Create</Button>
        </form>
      </section>
    </div>
  );
}
