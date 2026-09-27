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
        {/* Photos for members, initials for guests — the owner's call, made knowing its
            cost: it makes the member/guest split legible to strangers who opened the link.
            The same `Avatar` handles both rather than a second placeholder component,
            because initials here are the common case, not a fallback. Every guest and every
            fixture has a null `avatarUrl`, so a treatment that read as "failed to load"
            would be the thing most visitors see. */}
        <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="sm" />
        <span className="min-w-0">
          <span className="block truncate font-medium">{player.displayName}</span>
          {(player.snapHandle !== null || player.jerseyNo !== null || player.preferredPosition !== null) ? (
            <span className="block truncate text-xs text-foreground-muted">
              {[
                player.snapHandle === null ? null : `${socialPlatformLabel[player.socialPlatform ?? "snapchat"]} @${player.snapHandle}`,
                player.jerseyNo === null ? null : `#${player.jerseyNo}`,
                player.preferredPosition === null ? null : positionLabel[player.preferredPosition],
              ].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </span>
      </span>
      {showsReliabilityMark(player.badge) ? (
        <span className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-foreground-muted">
          Always shows
        </span>
      ) : null}
    </li>
  );
}

const positionLabel = {
  gk: "Goalkeeper",
  def: "Defender",
  mid: "Midfielder",
  fwd: "Forward",
} as const;

const socialPlatformLabel = {
  snapchat: "Snapchat",
  instagram: "Instagram",
  x: "X",
  other: "Social",
} as const;
