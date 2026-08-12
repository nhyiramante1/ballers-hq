import type { PublicMatch } from "@campus-ball/shared/contract";

type PublicPlayer = PublicMatch["players"][number];

/** Badge wording is deliberately soft — a reliability signal, not a public telling-off. */
const badgeCopy: Record<PublicPlayer["badge"], string> = {
  new: "New",
  always: "Always shows",
  usually: "Usually shows",
  flaky: "Sometimes misses",
};

export function PublicPlayerRow({ player }: { player: PublicPlayer }) {
  return (
    <li className="flex items-center justify-between gap-4 border-b border-divider py-3 last:border-b-0">
      <span className="font-medium">{player.displayName}</span>
      <span className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-foreground-muted">
        {badgeCopy[player.badge]}
      </span>
    </li>
  );
}
