import type { MatchStatus } from "@campus-ball/shared";
import { attended } from "@campus-ball/shared/rating";

/** Shared ratings/MVP post-match window decision. */
export function ratingWindowIsOpen(args: {
  status: MatchStatus;
  ratingsRevealAt: Date | null;
  checkedInAt: Date | null;
  attendance: "unknown" | "present" | "late" | "no_show";
  activeSquadMember?: boolean;
  now: Date;
}): boolean {
  return args.status === "completed" &&
    (args.activeSquadMember ?? attended(args)) &&
    args.ratingsRevealAt !== null &&
    args.now < args.ratingsRevealAt;
}
