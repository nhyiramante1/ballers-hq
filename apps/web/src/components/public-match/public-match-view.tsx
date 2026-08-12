import type { PublicMatch } from "@campus-ball/shared/contract";

import { PublicPlayerRow } from "./public-player-row";
import { PublicRoleRow } from "./public-role-row";
import { Panel, StatusPill, Stat } from "@/components/ui/surfaces";
import { Button } from "@/components/ui/button";
import { BallMark } from "@/components/brand/ball-mark";
import {
  ghanaKickoff,
  publicCountCopy,
  publicRoleBlocker,
  publicRosters,
} from "@/view-models/public-match";

export function PublicMatchView({ match }: { match: PublicMatch }) {
  const counts = publicCountCopy(match);
  const rosters = publicRosters(match);
  const blocker = publicRoleBlocker(match);
  const needed = Math.max(0, match.minPlayers - match.counts.confirmed);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 py-10 sm:px-8 sm:py-14">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <BallMark size={20} className="text-primary" />
          <span className="label-caps">Calvin Ballers</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {match.venueName}
            </h1>
            <p className="text-foreground-muted">
              {match.venueArea} · {ghanaKickoff(match.kickoffAt)} GMT
            </p>
          </div>
          <StatusPill status={match.status} />
        </div>
      </header>

      <Panel accent={match.status === "locked"} className="p-6">
        <div className="flex flex-wrap items-end gap-10">
          <Stat value={match.counts.confirmed} label="Confirmed" emphasis tone="primary" />
          {counts.likely ? (
            <Stat value={counts.likely} label="Likely to show" tone="muted" />
          ) : null}
          {counts.guests ? (
            <Stat value={counts.guests} label="Guests pending" tone="muted" />
          ) : null}
        </div>
        <p className="mt-6 border-t border-divider pt-4 text-sm text-foreground-muted">
          {needed > 0
            ? `${needed} more needed to lock this match.`
            : "Threshold met — this match is on."}
        </p>
      </Panel>

      {blocker ? (
        <p className="rounded-xl border border-warning/60 bg-warning/10 px-4 py-3 text-sm font-semibold text-warning">
          {blocker}
        </p>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="label-caps">
          Confirmed squad · {rosters.verified.length}
        </h2>
        <ul className="flex flex-col">
          {rosters.verified.map((player, i) => (
            // Display names are not unique — two Kofis would collide on name alone.
            <PublicPlayerRow key={`${player.displayName}-${i}`} player={player} />
          ))}
        </ul>
      </section>

      {rosters.pendingGuests.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="label-caps">
            Guests pending approval · {rosters.pendingGuests.length}
          </h2>
          <ul className="flex flex-col">
            {rosters.pendingGuests.map((player, i) => (
              <PublicPlayerRow key={`${player.displayName}-${i}`} player={player} />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="label-caps">Match roles</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {match.roles.map((role) => (
            <PublicRoleRow key={role.kind} role={role} />
          ))}
        </ul>
      </section>

      <a href="calvinballers://" className="mt-2">
        <Button size="lg" className="w-full">
          Open in Calvin Ballers
        </Button>
      </a>
    </main>
  );
}
