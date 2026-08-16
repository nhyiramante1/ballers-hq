import type { RsvpBadge as RsvpBadgeModel, RsvpTone } from "@/view-models/home";

/**
 * The viewer's own answer, worn by the card.
 *
 * Shape deliberately matches `StatusPill` — same pill, same size, same letter-spacing — so
 * that a card carrying both reads as one row of information rather than two competing
 * systems. They say different things: `StatusPill` is about the *match* ("MATCH IS ON"),
 * this is about *you* ("You're in").
 *
 * **The tones are a ladder.** Filled green is the destination and only `in` gets it;
 * `conditional` is the same hue as an outline, so a conditional pledge reads as one step
 * short of in rather than as a different species. `waitlist` is amber because green would
 * claim a place the person does not hold. `out` is muted because saying no is a clean act.
 */
const toneStyles: Record<RsvpTone, string> = {
  in: "border-primary bg-primary text-on-primary",
  conditional: "border-primary/70 text-primary",
  waitlist: "border-warning/70 text-warning",
  // The nudge. Dashed rather than solid so it reads as an *empty slot waiting to be filled*
  // instead of a state that has settled — the same reason an unfilled form field is drawn
  // differently from a disabled one.
  unanswered: "border-dashed border-primary text-primary",
  out: "border-border text-foreground-muted",
};

export function RsvpBadge({ badge }: { badge: RsvpBadgeModel }) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1",
        "text-[0.6875rem] font-bold uppercase tracking-[0.14em]",
        toneStyles[badge.tone],
      ].join(" ")}
    >
      {badge.tone === "in" ? (
        <span aria-hidden className="size-1.5 rounded-full bg-on-primary/70" />
      ) : null}
      {badge.label}
    </span>
  );
}
