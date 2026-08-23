import Link from "next/link";
import { Panel, StatusPill } from "@/components/ui/surfaces";
import { formatKickoff } from "@/view-models/public-match";
import { RsvpBadge } from "@/components/home/rsvp-badge";
import { matchRowBadge } from "@campus-ball/shared/match-rules";
import { homeCounts, type HomeMatch } from "@/view-models/home";

/**
 * A secondary match — one you could join, or another you are already in.
 *
 * Deliberately quieter than `NextMatchCard` and deliberately not a smaller copy of it:
 * no slot meter and no headline figure, because repeating that grammar at half size
 * would compete with the card that is supposed to dominate. What survives the shrink is
 * what a reader scans for — where, when, how many, and whether it is on.
 *
 * **Every row now carries the viewer's answer as a badge.** `showAnswer` used to be off
 * for the joinable list, because that list was unanswered by construction and the heading
 * said so. One upcoming list has no such heading, so the card has to carry it — and an
 * unanswered row is drawn to invite the tap rather than merely to report a gap.
 */
export function MatchRow({ match }: { match: HomeMatch }) {
  const counts = homeCounts(match);
  /**
   * `matchRowBadge`, not `rsvpBadge`: a finished match must not answer an RSVP question in the
   * present tense. Returns null when it cannot tell absence from an unrecorded match, so the
   * row simply carries no badge.
   */
  const badge = matchRowBadge(match);

  return (
    <Link href={`/matches/${match.id}`} className="block">
      {/* The nudge, and the reason it is on the container rather than only the badge:
          joining a ball is the most important action in this product, so an unanswered
          match should read as an invitation from across the screen rather than as a row
          you have to inspect. A ring instead of a heavier border so the card does not
          jump size between states and reflow the list. */}
      <Panel
        className={[
          "p-4 transition-colors sm:p-5",
          badge?.nudge
            ? "border-primary/40 ring-1 ring-primary/25 hover:border-primary"
            : "hover:border-border",
        ].join(" ")}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="text-base font-semibold tracking-tight">
              {match.venue.name}
            </h3>
            <p className="text-sm text-foreground-muted">
              {formatKickoff(match.kickoffAt, match.squad.timezone)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <StatusPill status={match.status} />
            <p className="text-sm text-foreground-muted">
              <span className="font-mono tabular font-semibold text-foreground">
                {counts.confirmed}
              </span>{" "}
              confirmed
              {counts.likely ? (
                <>
                  {" · "}
                  <span className="font-mono tabular">{counts.likely}</span> likely
                </>
              ) : null}
              {counts.guests ? (
                <>
                  {" · "}
                  <span className="font-mono tabular">{counts.guests}</span> pending
                </>
              ) : null}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-3">
          {/* Absent on a finished match nobody checked in to — see `matchRowBadge`: silence is
              the honest output when absence cannot be told from an unrecorded match. */}
          {badge ? <RsvpBadge badge={badge} /> : <span />}
          {/* Only on the state being encouraged. On any other row this would be a second
              call to action competing with the one that matters. */}
          {badge?.nudge ? (
            <span className="text-sm font-semibold text-primary">Answer this &rarr;</span>
          ) : null}
        </div>
      </Panel>
    </Link>
  );
}
