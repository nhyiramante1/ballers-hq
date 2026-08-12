import type { PublicMatch } from "@campus-ball/shared/contract";

type PublicPlayer = PublicMatch["players"][number];

export function PublicPlayerRow({ player }: { player: PublicPlayer }) {
  return <li className="flex items-center justify-between gap-4 border-b border-pitch-border py-3"><span>{player.displayName}</span><span className="text-xs uppercase tracking-wide text-muted">{player.badge}</span></li>;
}
