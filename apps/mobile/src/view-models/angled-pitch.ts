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
export function ownHalfAcrossPitch(yPercent: number): number {
  return Math.min(Math.max(yPercent * 2 - 100, 0), 100);
}
