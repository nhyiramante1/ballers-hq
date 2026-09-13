/**
 * **Projecting a flat lineup onto a pitch seen at an angle — CV-185, the hidden-lineup view.**
 *
 * When the other squad keeps its lineup private, yours fills the whole pitch and the pitch is seen
 * from behind the goal rather than from above. The owner's reference is a team-management screen:
 * the surface recedes, and **the players stay upright on it.**
 *
 * That is why this is arithmetic and not a CSS transform on everything. Tilting the container tilts
 * the names with it. The turf gets the transform; the markers get these coordinates, so they stand
 * on a receding surface instead of lying down on it.
 */
export type FlatPoint = { xPercent: number; yPercent: number };
export type AngledPoint = { xPercent: number; yPercent: number; scale: number };

/** How much narrower the far end of the pitch is than the near end. 1 would be no perspective. */
export const FAR_EDGE_WIDTH = 0.67;
/** How much smaller a player at the far end is drawn. */
export const FAR_EDGE_SCALE = 0.68;

/**
 * `yPercent` 0 is the far end. The mapping is deliberately non-linear: on a real pitch seen at an
 * angle, the far half occupies much less of the image than the near half, and an even spread is
 * what makes a flat drawing look flat.
 */
export function angledPoint({ xPercent, yPercent }: FlatPoint): AngledPoint {
  const depth = Math.min(Math.max(yPercent / 100, 0), 1);
  const projected = Math.pow(depth, 0.72);
  const width = FAR_EDGE_WIDTH + (1 - FAR_EDGE_WIDTH) * projected;
  return {
    xPercent: 50 + (xPercent - 50) * width,
    yPercent: projected * 100,
    scale: FAR_EDGE_SCALE + (1 - FAR_EDGE_SCALE) * projected,
  };
}

/**
 * **One team's half, opened out onto the whole pitch.**
 *
 * `lineupMarkerCoordinates` places a team inside its own half, because the ordinary drawing has an
 * opposing team in the other one. Here there is nobody in the other half, so the same formation is
 * stretched across all of it — otherwise every player lands in the near quarter, the lines sit a
 * few points apart, and the markers overlap.
 *
 * Team `a` runs from the halfway line at 50 to its own goal at 100, so doubling the distance past
 * halfway is the whole of it: 50 stays at 0 and 100 stays at 100. Values above the halfway line
 * cannot occur for this team and are clamped rather than reflected, so a bad input is drawn at the
 * far edge instead of silently appearing on the wrong side.
 */
export function ownHalfAcrossPitch(yPercent: number, team: 'a' | 'b' = 'a'): number {
  const stretched = team === 'a' ? yPercent * 2 - 100 : 100 - yPercent * 2;
  return Math.min(Math.max(stretched, 0), 100);
}

/**
 * **Where a marker is drawn, flat or angled — the one answer both pitches and the drop shirt use.**
 *
 * CV-184 established that a preview and a placement must come from one calculation or they drift.
 * The angled editor reintroduced exactly that drift in a new dimension: bands and markers were
 * projected while the hover shirt was still drawn from flat coordinates, so the shirt stopped
 * marking where the drop would land. **One function now answers for all three.**
 */
export function projectedMarkerPoint(
  point: FlatPoint,
  team: 'a' | 'b',
  angled: boolean,
): AngledPoint {
  if (!angled) return { xPercent: point.xPercent, yPercent: point.yPercent, scale: 1 };
  return angledPoint({
    xPercent: point.xPercent,
    yPercent: ownHalfAcrossPitch(point.yPercent, team),
  });
}

export type FlatBand = { topPercent: number; heightPercent: number };
export type AngledBand = {
  topPercent: number;
  heightPercent: number;
  leftPercent: number;
  widthPercent: number;
};

/**
 * **A drop band, projected onto the angled pitch — CV-185's editor half.**
 *
 * The editor resolves a drop by **measuring the band views that are actually on screen**, and it
 * finds the insertion point from the touch's proportion across that measured rect. So an angled
 * editor does not need a touch un-projected back onto a flat pitch: draw each band where the
 * projection puts it, and both the hit test and the insertion index keep working unchanged.
 *
 * **A rectangle, not a trapezoid.** The real band narrows continuously from its near edge to its
 * far one; this takes the width at its middle. The error is at the corners of a band that is
 * already a generous target, and a trapezoid would buy nothing the hit test can use — a measured
 * view rect is a rectangle whatever is painted inside it.
 *
 * **The proportion across a band survives projection**, which is what makes the insertion index
 * safe: markers inside a band are compressed toward the centre by exactly the factor the band
 * itself is, so a touch a third of the way across still lands a third of the way across.
 */
export function angledBand(
  { topPercent, heightPercent }: FlatBand,
  team: 'a' | 'b' = 'a',
): AngledBand {
  /**
   * **Each side is seen from its own goal.** Team B's bands live in the upper half (`2..49`) and
   * team A's in the lower (`51..98`); feeding B's numbers through A's mapping clamped every one of
   * them to zero, which collapsed all four away drop targets onto the far edge. The two edges of a
   * band also swap under that mirror, so they are ordered after projection rather than assumed.
   */
  const first = angledPoint({ xPercent: 50, yPercent: ownHalfAcrossPitch(topPercent, team) });
  const second = angledPoint({
    xPercent: 50,
    yPercent: ownHalfAcrossPitch(topPercent + heightPercent, team),
  });
  const top = first.yPercent <= second.yPercent ? first : second;
  const bottom = first.yPercent <= second.yPercent ? second : first;
  const middleDepth = (top.yPercent + bottom.yPercent) / 200;
  const width = FAR_EDGE_WIDTH + (1 - FAR_EDGE_WIDTH) * middleDepth;
  return {
    topPercent: top.yPercent,
    heightPercent: Math.max(0, bottom.yPercent - top.yPercent),
    leftPercent: 50 - (width * 100) / 2,
    widthPercent: width * 100,
  };
}
