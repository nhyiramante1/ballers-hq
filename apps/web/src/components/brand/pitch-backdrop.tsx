/**
 * Pitch markings, drawn to real proportions rather than approximated.
 *
 * A regulation pitch is 105 × 68 m, so the viewBox is 1050 × 680 (decimetres) and
 * every measurement below is the actual laws-of-the-game figure. Footballers notice
 * when a centre circle is the wrong size even if they can't say why, and getting it
 * right is the difference between "football themed" and "made by someone who plays".
 *
 *   penalty area   16.5 deep × 40.32 wide
 *   goal area       5.5 deep × 18.32 wide
 *   centre circle   9.15 radius
 *   penalty spot   11 from the goal line
 *   corner arc      1 radius
 *
 * Vector, self-authored, no external request — it costs about 2 KB and scales to any
 * screen, which a photograph would not.
 */
export function PitchBackdrop({ className = "" }: { className?: string }) {
  const W = 1050;
  const H = 680;
  const penH = 403.2;
  const penD = 165;
  const goalH = 183.2;
  const goalD = 55;
  const penY = (H - penH) / 2;
  const goalY = (H - goalH) / 2;

  return (
    <svg
      className={className}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Mown stripes. Real pitches are cut in bands; it reads as grass without
            needing a texture bitmap. */}
        <pattern id="mow" width={W / 8} height={H} patternUnits="userSpaceOnUse">
          <rect width={W / 16} height={H} fill="currentColor" opacity="0.045" />
        </pattern>
        {/* The penalty arc is only drawn where it leaves the box, so each half gets a
            clip that excludes the penalty area. */}
        <clipPath id="outsideLeftBox">
          <rect x={penD} y="0" width={W - penD} height={H} />
        </clipPath>
        <clipPath id="outsideRightBox">
          <rect x="0" y="0" width={W - penD} height={H} />
        </clipPath>
      </defs>

      <rect width={W} height={H} fill="url(#mow)" />

      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        opacity="0.5"
        vectorEffect="non-scaling-stroke"
      >
        <rect x="4" y="4" width={W - 8} height={H - 8} />
        <line x1={W / 2} y1="4" x2={W / 2} y2={H - 4} />
        <circle cx={W / 2} cy={H / 2} r="91.5" />

        <rect x="4" y={penY} width={penD} height={penH} />
        <rect x="4" y={goalY} width={goalD} height={goalH} />
        <path
          d="M 110 588.5 A 91.5 91.5 0 0 0 110 91.5"
          clipPath="url(#outsideLeftBox)"
        />

        <rect x={W - penD - 4} y={penY} width={penD} height={penH} />
        <rect x={W - goalD - 4} y={goalY} width={goalD} height={goalH} />
        <path
          d={`M ${W - 110} 91.5 A 91.5 91.5 0 0 0 ${W - 110} 588.5`}
          clipPath="url(#outsideRightBox)"
        />

        <path d="M 4 14 A 10 10 0 0 0 14 4" />
        <path d={`M ${W - 14} 4 A 10 10 0 0 0 ${W - 4} 14`} />
        <path d={`M 4 ${H - 14} A 10 10 0 0 1 14 ${H - 4}`} />
        <path d={`M ${W - 4} ${H - 14} A 10 10 0 0 1 ${W - 14} ${H - 4}`} />
      </g>

      <g fill="currentColor" opacity="0.55">
        <circle cx={W / 2} cy={H / 2} r="5" />
        <circle cx="110" cy={H / 2} r="5" />
        <circle cx={W - 110} cy={H / 2} r="5" />
      </g>
    </svg>
  );
}
