import type { MatchDetail } from "@campus-ball/shared/contract";

import { RsvpControls } from "./rsvp-controls";
import { formatKickoff } from "@/view-models/public-match";
import { authedMatchSummary } from "@/view-models/authed-match";

/**
 * A match as its own squad sees it.
 *
 * Deliberately not the poster. `/m/[slug]` answers a stranger's questions in a stranger's
 * order — *is this happening, when, can I get in* — because it is reached cold from a link.
 * Someone here is signed in and already knows what this is; their question is narrower and
 * it is **"am I in, and who else is?"** So their own answer leads, and the roster is real
 * names rather than the poster's privacy-filtered projection.
 *
 * `counts.confirmed` and `counts.guestsPending` are rendered separately and never summed.
 * That is the invariant the product rests on: an unapproved guest is not a player who is
 * coming, and a screen that adds them together tells the host a number they will act on and
 * that is not true.
 */
export function AuthedMatchView({ match }: { match: MatchDetail }) {
  const summary = authedMatchSummary(match);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          {summary.statusLabel}
        </p>
        <h1 className="text-3xl font-semibold text-foreground">{match.venue.name}</h1>
        <p className="text-foreground-muted">
          {match.venue.area} · {formatKickoff(match.kickoffAt)}
        </p>
      </header>

      <section aria-label="Turnout" className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p className="text-4xl font-semibold text-foreground">
          {match.counts.confirmed}
          <span className="ml-2 text-sm font-normal uppercase tracking-[0.14em] text-foreground-muted">
            confirmed
          </span>
        </p>
        {/* Never folded into the number above. An unapproved guest is not somebody who is
            coming, and merging the two is the exact dishonesty this product exists to
            remove — the count on this screen is the one a host acts on. */}
        {match.counts.guestsPending > 0 && (
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-warning">
            {match.counts.guestsPending} guest{match.counts.guestsPending === 1 ? "" : "s"} pending
          </p>
        )}
      </section>

      <section aria-label="Your answer" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          Your answer
        </h2>
        {summary.answerable ? (
          // A client island inside a server component, the same seam `PublicMatchView` uses
          // for its guest form. The page stays server-rendered; only the control that needs
          // state is shipped to the browser.
          <RsvpControls matchId={match.id} current={match.viewer.rsvp} />
        ) : (
          <p className="text-foreground-muted">{summary.closedReason}</p>
        )}
      </section>

      <section aria-label="Squad" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          Squad · {summary.confirmedPlayers.length}
        </h2>
        <ul className="flex flex-col gap-2">
          {summary.confirmedPlayers.map((player) => (
            <li key={player.id} className="flex items-center justify-between gap-3">
              <span className="text-foreground">{player.displayName}</span>
              <span className="text-xs uppercase tracking-[0.14em] text-foreground-muted">
                {player.rsvp}
              </span>
            </li>
          ))}
        </ul>
        {summary.confirmedPlayers.length === 0 && (
          <p className="text-foreground-muted">Nobody has answered yet.</p>
        )}
      </section>
    </main>
  );
}
