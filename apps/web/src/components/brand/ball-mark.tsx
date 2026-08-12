/**
 * The ball. Central pentagon with seams running to the edge — the minimum that still
 * reads as a football rather than a generic circle, and it survives being shrunk to a
 * 16px favicon or a tab icon.
 */
export function BallMark({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label="Football"
    >
      <circle cx="50" cy="50" r="46" fill="currentColor" />
      <g fill="none" stroke="var(--color-background)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="50,28 70.93,43.2 62.93,67.8 37.07,67.8 29.07,43.2" />
        <line x1="50" y1="28" x2="50" y2="4" />
        <line x1="70.93" y1="43.2" x2="93.74" y2="35.79" />
        <line x1="62.93" y1="67.8" x2="77.04" y2="87.22" />
        <line x1="37.07" y1="67.8" x2="22.96" y2="87.22" />
        <line x1="29.07" y1="43.2" x2="6.26" y2="35.79" />
      </g>
    </svg>
  );
}
