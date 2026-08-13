/**
 * One pip per place needed; filled pips are confirmed players.
 *
 * The product's whole claim is that its count is true. A bare "8 confirmed" asks the
 * reader to believe a number; eight filled pips beside two empty ones shows the same
 * fact in a form that cannot overstate itself — you can check it by looking. That is
 * the thesis rendered as a control rather than asserted in copy.
 *
 * It also answers the cold visitor's real question — "can I still get in?" — faster
 * than any sentence: the empty pips are the spaces left.
 */
export function SlotMeter({
  filled,
  total,
  surplus,
  tone = "primary",
}: {
  filled: number;
  total: number;
  surplus: number;
  tone?: "primary" | "warning";
}) {
  const pips = Array.from({ length: total }, (_, i) => i < filled);
  const fillClass = tone === "warning" ? "bg-warning" : "bg-primary";

  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex items-center gap-1"
        role="img"
        aria-label={
          surplus > 0
            ? `${filled} of ${total} places filled, plus ${surplus} more confirmed`
            : `${filled} of ${total} places filled`
        }
      >
        {pips.map((isFilled, i) => (
          <span
            key={i}
            className={[
              "h-2.5 flex-1 rounded-full transition-colors",
              // Empty slots are an outline rather than a faint fill, so they read as
              // "space available" instead of "dimmed and unavailable".
              isFilled ? fillClass : "border border-border bg-transparent",
            ].join(" ")}
          />
        ))}
      </div>
      {surplus > 0 ? (
        <p className="text-xs text-foreground-muted">
          +{surplus} beyond the {total} needed
        </p>
      ) : null}
    </div>
  );
}
