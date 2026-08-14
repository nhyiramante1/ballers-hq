import type { PublicMatch } from "@campus-ball/shared/contract";

import { Avatar } from "@/components/ui/avatar";
import { showsReliabilityMark } from "@/view-models/public-match";

type PublicPlayer = PublicMatch["players"][number];

/**
 * A name on the poster.
 *
 * Every row used to carry its tier — "Always shows", "Usually shows", "Sometimes
 * misses" — on a page that anyone with the link can open. That is now positive-only
 * (see `showsReliabilityMark`), so the mark reads as a nod to the people who always
 * turn up rather than as a public assessment of everyone else.
 *
 * A row with no mark is just a name, which is what the roster is for: the question
 * this section answers is "who is coming", and the names answer it.
 */
export function PublicPlayerRow({ player }: { player: PublicPlayer }) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-divider py-3 last:border-b-0">
      <span className="flex min-w-0 items-center gap-3">
        {/* Initials, never a photo: `publicMatchSchema` carries no `avatarUrl` on purpose —
            this page is opened by whoever the link reached. Widening it would publish
            everyone's provider photo to strangers, which is the owner's call, not a
            styling decision. See the note on the board. */}
        <Avatar displayName={player.displayName} avatarUrl={null} size="sm" />
        <span className="truncate font-medium">{player.displayName}</span>
      </span>
      {showsReliabilityMark(player.badge) ? (
        <span className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-foreground-muted">
          Always shows
        </span>
      ) : null}
    </li>
  );
}
