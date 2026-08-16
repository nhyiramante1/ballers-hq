import Link from "next/link";
import { Panel, StatusPill } from "@/components/ui/surfaces";
import { formatKickoff } from "@/view-models/public-match";
import { homeCounts, viewerRsvpCopy, type HomeMatch } from "@/view-models/home";

/**
 * A secondary match — one you could join, or another you are already in.
 *
 * Deliberately quieter than `NextMatchCard` and deliberately not a smaller copy of it:
 * no slot meter and no headline figure, because repeating that grammar at half size
 * would compete with the card that is supposed to dominate. What survives the shrink is
 * what a reader scans for — where, when, how many, and whether it is on.
 *
 * `showAnswer` is off for the joinable list, where every row is unanswered by
 * construction and printing "You haven't answered" on each would be noise.
 */
export function MatchRow({
  match,
  showAnswer = false,
}: {
  match: HomeMatch;
  showAnswer?: boolean;
}) {
  const counts = homeCounts(match);

  return (
    <Link href={`/matches/${match.id}`} className="block">
      <Panel className="p-4 transition-colors hover:border-border sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="text-base font-semibold tracking-tight">
              {match.venue.name}
            </h3>
            <p className="text-sm text-foreground-muted">
              {formatKickoff(match.kickoffAt)}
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
        {showAnswer ? (
          <p className="mt-3 border-t border-divider pt-3 text-sm font-medium text-foreground">
            {viewerRsvpCopy(match.viewer.rsvp)}
          </p>
        ) : null}
      </Panel>
    </Link>
  );
}
