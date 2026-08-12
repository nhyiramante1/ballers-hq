import type { ReactNode } from "react";
import type { MatchStatus } from "@campus-ball/shared";

export function Panel({
  children,
  className = "",
  accent = false,
}: {
  children: ReactNode;
  className?: string;
  /** Draws the lime top rule used to mark the match you're being asked to act on. */
  accent?: boolean;
}) {
  return (
    <section
      className={[
        "relative overflow-hidden rounded-2xl border border-divider bg-panel/85",
        "backdrop-blur-[2px] shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)]",
        className,
      ].join(" ")}
    >
      {accent ? (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary to-transparent"
        />
      ) : null}
      {children}
    </section>
  );
}

/**
 * Status is the single most important thing on any match surface — it's the answer to
 * "is this actually happening". Each state gets a distinct hue *and* a distinct word,
 * never colour alone.
 */
type StatusStyle = { label: string; cls: string };

const statusStyles: Record<MatchStatus, StatusStyle> = {
  draft: { label: "Draft", cls: "bg-panel-raised text-foreground-muted border-divider" },
  filling: { label: "Filling", cls: "bg-panel-raised text-foreground border-border" },
  locked: { label: "Match is on", cls: "bg-primary text-on-primary border-transparent" },
  at_risk: { label: "At risk", cls: "bg-warning text-on-warning border-transparent" },
  live: { label: "Live", cls: "bg-primary text-on-primary border-transparent" },
  completed: { label: "Played", cls: "bg-panel-raised text-foreground-muted border-divider" },
  settled: { label: "Settled", cls: "bg-panel-raised text-foreground-muted border-divider" },
  cancelled: { label: "Cancelled", cls: "bg-danger text-on-danger border-transparent" },
};

export function StatusPill({ status }: { status: MatchStatus }) {
  const style = statusStyles[status];
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1",
        "text-[0.6875rem] font-bold uppercase tracking-[0.14em]",
        style.cls,
      ].join(" ")}
    >
      {status === "locked" || status === "live" ? (
        <span aria-hidden className="size-1.5 rounded-full bg-on-primary/70" />
      ) : null}
      {style.label}
    </span>
  );
}

/**
 * The count block. `emphasis` carries the headline number; everything beside it is
 * deliberately quieter, because the confirmed figure is the thing people came to read.
 */
export function Stat({
  value,
  label,
  emphasis = false,
  tone = "default",
}: {
  value: string | number;
  label: string;
  emphasis?: boolean;
  tone?: "default" | "primary" | "muted";
}) {
  const toneCls =
    tone === "primary"
      ? "text-primary"
      : tone === "muted"
        ? "text-foreground-muted"
        : "text-foreground";
  return (
    <div className="flex flex-col gap-1">
      <span
        className={[
          "tabular font-mono leading-none tracking-tight",
          emphasis ? "text-5xl sm:text-6xl font-bold" : "text-2xl font-semibold",
          toneCls,
        ].join(" ")}
      >
        {value}
      </span>
      <span className="label-caps">{label}</span>
    </div>
  );
}
