import type { PublicMatch } from "@campus-ball/shared/contract";

type PublicRole = PublicMatch["roles"][number];

export function PublicRoleRow({ role }: { role: PublicRole }) {
  const missing = role.isRequired && role.claimedByName === null;
  return <li className={`flex items-center justify-between gap-4 rounded-lg border p-3 ${missing ? "border-warning text-warning" : "border-pitch-border"}`}><span className="uppercase">{role.kind}</span><span>{role.claimedByName ?? (role.isRequired ? "Needed" : "Open")}</span></li>;
}
