import type { PublicMatch } from "@campus-ball/shared/contract";

type PublicRole = PublicMatch["roles"][number];

export function PublicRoleRow({ role }: { role: PublicRole }) {
  // An unclaimed required role is the reason a match cannot lock, so it gets the
  // warning treatment rather than sitting quietly in the list.
  const missing = role.isRequired && role.claimedByName === null;

  return (
    <li
      className={[
        "flex items-center justify-between gap-4 rounded-xl border px-3.5 py-3 text-sm",
        missing
          ? "border-warning/60 bg-warning/10 text-warning"
          : "border-divider bg-panel/60",
      ].join(" ")}
    >
      <span className="font-bold uppercase tracking-[0.12em] text-[0.6875rem]">
        {role.kind}
      </span>
      <span className={missing ? "font-semibold" : "text-foreground-muted"}>
        {role.claimedByName ?? (role.isRequired ? "Needed" : "Open")}
      </span>
    </li>
  );
}
