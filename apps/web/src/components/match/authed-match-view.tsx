import { RemoveHistoryControl } from "./remove-history-control";
import { revealedDayScore, latenessSummary, latenessDetails } from "@campus-ball/shared/rating";
import { arrivalLabel, comingLater } from "@campus-ball/shared/arrivals";
import type { MatchDetail } from "@campus-ball/shared/contract";
import { attendanceReview, fullTimeAttribution } from "@campus-ball/shared/match-rules";
import { UndoFullTimeButton } from "./undo-full-time-button";

import { AddPlayerControls } from "./add-player-controls";
import { RsvpControls } from "./rsvp-controls";
import { NotPlayedControl } from "./not-played-control";
import { VouchButton } from "./vouch-button";
import { GuestApprovalControls } from "./guest-approval-controls";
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
export function AuthedMatchView({ match, viewerId }: {
  match: MatchDetail;
  /**
   * The signed-in user, threaded from the page's session — `MatchDetail.viewer` carries
   * `isHost` and `hasCheckedIn` but no identity of its own.
   *
   * **Required rather than defaulted, and that is the whole point.** Without it a checked-in
   * player is offered "They were there" on their own absence and the server refuses them,
   * which is the dead-control failure this codebase keeps rejecting. A default would let a
   * caller omit it silently; `null` stays permitted, because a page that genuinely has no
   * session has to be able to say so, but it has to say so on purpose.
   */
  viewerId: string | null;
}) {
  const summary = authedMatchSummary(match);
  const endedLabel = fullTimeAttribution(match);
  const pendingGuests = match.players.filter((player) =>
    player.source === "web_guest" && !player.isVerified);
  // CV-35. Null on everything that is not `completed` or `settled`, which is what keeps the
  // section off a match that has not been played yet.
  const review = attendanceReview({
    status: match.status,
    players: match.players,
    isHost: match.viewer.isHost,
    hasCheckedIn: match.viewer.hasCheckedIn,
    viewerId,
  });

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 py-10">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          {summary.statusLabel}
        </p>
        <h1 className="text-3xl font-semibold text-foreground">{match.venue.name}</h1>
        <p className="text-foreground-muted">
          {match.venue.area} · {formatKickoff(match.kickoffAt, match.squad.timezone)}
        </p>
      </header>

      {endedLabel && <section aria-label="Full time" className="flex flex-col gap-3">
        <p>{endedLabel}</p>
        {match.viewer.canUndoFullTime && match.fullTimeUndoUntil && <UndoFullTimeButton matchId={match.id} until={match.fullTimeUndoUntil} />}
      </section>}
      <RemoveHistoryControl matchId={match.id} cancelled={match.status === 'cancelled'} hiddenAt={match.hiddenFromHistoryAt}
        availableAt={match.viewer.historyRemovalAvailableAt} />
      <NotPlayedControl matchId={match.id} notPlayedAt={match.notPlayedAt} attendanceUnrecorded={match.attendanceUnrecorded}
        canMarkNotPlayed={match.viewer.canMarkNotPlayed} canUndoNotPlayed={match.viewer.canUndoNotPlayed} />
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

      {viewerId && revealedDayScore(match.ratingReceived) !== null && match.ratingReceived?.status === 'revealed' &&
        <section aria-label="Your rating" className="flex flex-col gap-2 rounded-xl border border-border p-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">Your rating</h2>
          <p className="text-4xl font-bold text-primary">{Math.round(revealedDayScore(match.ratingReceived)!)}</p>
          <p>On the day</p>
          {latenessSummary(match.ratingReceived.adjustment) && <p className="text-sm text-foreground-muted">{latenessSummary(match.ratingReceived.adjustment)}</p>}
          {latenessDetails(match.ratingReceived.adjustment) && <p className="text-xs text-foreground-muted">{latenessDetails(match.ratingReceived.adjustment)}</p>}
        </section>}
      <section aria-label="Your answer" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          Your answer
        </h2>
        {summary.answerable ? (
          // A client island inside a server component, the same seam `PublicMatchView` uses
          // for its guest form. The page stays server-rendered; only the control that needs
          // state is shipped to the browser.
          <RsvpControls match={{
            id: match.id, kickoffAt: match.kickoffAt, arrangedArrivalAt: match.players.find(player=>player.userId===viewerId)?.arrangedArrivalAt, squad: match.squad, awaySquad: match.awaySquad, opponentResponse: match.opponentResponse,
            viewer: {
              rsvp: match.viewer.rsvp,
              sideSelectionNeeded: match.viewer.sideSelectionNeeded,
              viewerSquadId: match.viewer.viewerSquadId,
            },
          }} />
        ) : (
          <p className="text-foreground-muted">{summary.closedReason}</p>
        )}
      </section>

      {review && (
        <section aria-label="What happened" className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
            What happened
          </h2>
          {review.summary && <p className="text-foreground-muted">{review.summary}</p>}
          {review.rows.length === 0 ? (
            /* Says what is missing and not why. The client cannot tell "never locked" from
               "attendance close has not run", and guessing between them here would state a
               cause to the one person best placed to notice it is wrong. */
            <p className="text-foreground-muted">No attendance was recorded for this ball.</p>
          ) : (
            <>
              {review.rows.some((row) => row.canVouch) && (
                <p className="text-foreground-muted">
                  Marked absent by mistake? Vouching puts their show rate back.
                </p>
              )}
              <ul className="flex flex-col gap-2">
                {review.rows.map((row) => (
                  <li key={row.player.id} className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-foreground">{row.player.displayName}</span>
                    <span className="flex flex-wrap items-center gap-3">
                      <span
                        className={`text-xs uppercase tracking-[0.14em] ${
                          row.tone === "warning" ? "text-warning" : "text-foreground-muted"
                        }`}
                      >
                        {arrivalLabel(row.player) ?? row.label}
                      </span>
                      {row.vouchedBy && (
                        <span className="text-xs text-foreground-muted">
                          Vouched by {row.vouchedBy.displayName}{row.vouchedBy.at ? ` at ${new Date(row.vouchedBy.at).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:match.squad.timezone})}` : ""}
                        </span>
                      )}
                      {row.canVouch && (
                        <VouchButton
                          matchId={match.id}
                          playerId={row.player.id}
                          displayName={row.player.displayName}
                        />
                      )}
                      {row.canUndoVouch && (
                        <VouchButton
                          matchId={match.id}
                          playerId={row.player.id}
                          displayName={row.player.displayName}
                          undo
                        />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {review.unrecorded > 0 && (
                <p className="text-xs text-foreground-muted">{review.unrecorded} not recorded.</p>
              )}
              {/* Only once the record is closed. Saying nothing while it is open would leave
                  a reader unable to tell an open review from a shut one. */}
              {!review.isOpen && <p className="text-xs text-foreground-muted">This record is final.</p>}
            </>
          )}
        </section>
      )}

      {match.viewer.canManageGuests === true && pendingGuests.length > 0 && (
        <section aria-label="Pending guests" className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
            Pending guests · {pendingGuests.length}
          </h2>
          <ul className="flex flex-col gap-3">
            {pendingGuests.map((player) => (
              <li key={player.id} className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-foreground">{player.displayName}</span>
                <GuestApprovalControls
                  matchId={match.id}
                  playerId={player.id}
                  displayName={player.displayName}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {(match.counts.comingLater ?? 0) > 0 && <section aria-label="Coming later" className="flex flex-col gap-2"><h2>+{match.counts.comingLater} coming later</h2>{match.players.filter(comingLater).map(player=><p key={player.id}>{player.displayName} · on the bench until arrival</p>)}</section>}
      {match.viewer.canAddPlayer && <AddPlayerControls match={match} />}
      <section aria-label="Squad" className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-foreground-muted">
          Squad · {summary.confirmedPlayers.length}
        </h2>
        <ul className="flex flex-col gap-2">
          {summary.confirmedPlayers.map((player) => (
            <li key={player.id} className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-foreground">{player.displayName}</span>
              <span className="text-xs uppercase tracking-[0.14em] text-foreground-muted">
                {arrivalLabel(player) ?? player.rsvp}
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
