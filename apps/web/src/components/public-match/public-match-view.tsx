import type { PublicMatch } from "@campus-ball/shared/contract";

import { PublicPlayerRow } from "./public-player-row";
import { PublicRoleRow } from "./public-role-row";
import { ghanaKickoff, publicCountCopy, publicRoleBlocker, publicRosters, publicStatusCopy } from "@/view-models/public-match";

export function PublicMatchView({ match }: { match: PublicMatch }) {
  const counts = publicCountCopy(match);
  const rosters = publicRosters(match);
  const blocker = publicRoleBlocker(match);
  const risk = match.status === "at_risk" || blocker !== null;

  return <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-8 px-4 py-12 sm:px-8">
    <header className="flex flex-col gap-3"><p className={`text-sm font-bold tracking-[0.2em] ${risk ? "text-warning" : "text-primary"}`}>{publicStatusCopy(match.status)}</p><h1 className="text-4xl font-black tracking-tight">{match.venueName}</h1><p className="text-muted">{match.venueArea} · {ghanaKickoff(match.kickoffAt)} GMT</p></header>
    <section aria-label="Attendance" className="rounded-2xl border border-pitch-border bg-surface p-5"><p className="font-mono text-6xl font-black text-primary">{match.counts.confirmed}</p><p className="font-bold uppercase">Confirmed</p><div className="mt-3 flex flex-wrap gap-4 text-muted">{counts.likely && <span>{counts.likely}</span>}{counts.guests && <span className="text-warning">{counts.guests}</span>}<span>{Math.max(0, match.minPlayers - match.counts.confirmed)} needed to lock</span></div></section>
    {blocker && <p className="rounded-lg border border-warning p-3 font-bold uppercase text-warning">{blocker}</p>}
    <section><h2 className="mb-2 text-2xl font-bold">Verified squad · {rosters.verified.length}</h2><ul>{rosters.verified.map((player) => <PublicPlayerRow key={player.displayName} player={player} />)}</ul></section>
    {rosters.pendingGuests.length > 0 && <section><h2 className="mb-2 text-2xl font-bold">Guests pending · {rosters.pendingGuests.length}</h2><ul>{rosters.pendingGuests.map((player) => <PublicPlayerRow key={player.displayName} player={player} />)}</ul></section>}
    <section><h2 className="mb-3 text-2xl font-bold">Match roles</h2><ul className="grid gap-2 sm:grid-cols-2">{match.roles.map((role) => <PublicRoleRow key={role.kind} role={role} />)}</ul></section>
    <a href="calvinballers://" className="rounded-xl bg-primary px-5 py-4 text-center font-bold text-background">Open Calvin Ballers</a>
  </main>;
}
