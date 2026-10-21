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
export const FAR_EDGE_WIDTH = 0.72;
/** How much smaller a player at the far end is drawn — the same foreshortening as the ground. */
export const FAR_EDGE_SCALE = FAR_EDGE_WIDTH;

/**
 * `yPercent` 0 is the far end.
 *
 * **True perspective, owner 2026-09-15: "the drawing and proportions look quite off".** The first
 * mapping was `depth^0.72`, which *stretches* the far end — the far penalty box drew twice the size
 * of the near one, the opposite of looking down a pitch. A ground plane seen at an angle is uniform
 * in `1/z`: with distance growing linearly from the near edge (1) to the far edge (`1/FAR_EDGE_WIDTH`),
 * width, spacing and player size all scale by `1/z`, so the far half compresses and the near half
 * opens up, and markers, bands and paint stay on one projection.
 */
export function angledPoint({ xPercent, yPercent }: FlatPoint): AngledPoint {
  const depth = Math.min(Math.max(yPercent / 100, 0), 1);
  const farZ = 1 / FAR_EDGE_WIDTH;
  const inverseZ = 1 / (farZ + (1 - farZ) * depth);
  const projected = (inverseZ - FAR_EDGE_WIDTH) / (1 - FAR_EDGE_WIDTH);
  return {
    xPercent: 50 + (xPercent - 50) * inverseZ,
    yPercent: projected * 100,
    scale: inverseZ,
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
  const stretched = Math.min(Math.max(team === 'a' ? yPercent * 2 - 100 : 100 - yPercent * 2, 0), 100);
  return formationDepth(stretched);
}

/**
 * **Line depths measured from the owner's team-management reference, 2026-09-15:** "the defenders and
 * keeper are too high up the pitch". Read off that screen and un-projected, its lines stand at
 * roughly 12% (striker), 50% (midfield), 71% (back line) and 90% (keeper) of the pitch's depth. The
 * shared layout's four line anchors (13, 38, 64, 86 once opened across the pitch) are pinned to those
 * depths and interpolated between, so drop bands stay contiguous and ordered.
 */
const DEPTH_STOPS: readonly (readonly [number, number])[] = [
  [0, 3], [13, 12], [38, 48], [64, 71], [86, 90], [100, 98],
];

function formationDepth(stretched: number): number {
  for (let index = 1; index < DEPTH_STOPS.length; index += 1) {
    const [x1, y1] = DEPTH_STOPS[index]!;
    const [x0, y0] = DEPTH_STOPS[index - 1]!;
    if (stretched <= x1) return y0 + ((stretched - x0) / (x1 - x0)) * (y1 - y0);
  }
  return DEPTH_STOPS[DEPTH_STOPS.length - 1]![1];
}

/** Where a one-side formation starts and ends in pitch depth (0 = far goal line, 100 = near). */
export const FORMATION_FAR = 3;
export const FORMATION_NEAR = 98;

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
  oneSide = angled,
): AngledPoint {
  if (!angled) return { xPercent: point.xPercent, yPercent: oneSide ? ownHalfAcrossPitch(point.yPercent, team) : point.yPercent, scale: 1 };
  return angledPoint({
    xPercent: point.xPercent,
    yPercent: ownHalfAcrossPitch(point.yPercent, team),
  });
}

export type DrawnSegment = { x1: number; y1: number; x2: number; y2: number };
export type DrawnStripe = { top: number; height: number; centreX: number; topWidth: number; bottomWidth: number };

/** Round paint to physical pixels without changing the marker/drop projection. */
export const pitchPixel = (value: number, pixelRatio: number) => Math.round(value * pixelRatio) / pixelRatio;

/** A round-ended chord with an extra stroke's worth of overlap; no extra joint Views. */
export function pitchSegmentStroke(segment: DrawnSegment, pixelRatio: number) {
  const dx = segment.x2 - segment.x1, dy = segment.y2 - segment.y1;
  const thickness = Math.max(1, Math.round(1.25 * pixelRatio)) / pixelRatio;
  const width = Math.ceil((Math.hypot(dx, dy) + thickness) * pixelRatio) / pixelRatio;
  return {
    width, thickness,
    // Keep the centre on the chord. Rounding these origins again can move
    // adjacent caps in opposite directions and reintroduce a sawtooth edge.
    left: (segment.x1 + segment.x2 - width) / 2,
    top: (segment.y1 + segment.y2 - thickness) / 2,
    rotation: Math.atan2(dy, dx),
  };
}

/**
 * **The paint of the angled pitch, in pixels, from the players' own projection — owner 2026-09-14.**
 *
 * Pitch coordinates are `u` across (0–100 = touchline to touchline) and `v` in depth (0 = far goal
 * line, 100 = near). Everything is pushed through `angledPoint`, the function the markers and drop
 * bands already use, so the far goal line sits exactly where a striker's projection expects it.
 * Proportions follow a 68 × 105 m pitch: boxes 40.3 × 16.5 m and 18.3 × 5.5 m, a 9.15 m circle.
 */
export function angledPitchDrawing(width: number, height: number, pixelRatio?: number): {
  stripes: DrawnStripe[];
  segments: DrawnSegment[];
  spots: { x: number; y: number }[];
} {
  const projected = (u: number, v: number) => {
    const point = angledPoint({ xPercent: u, yPercent: v });
    return { x: (point.xPercent / 100) * width, y: (point.yPercent / 100) * height };
  };
  const snapped = (point: { x: number; y: number }) => pixelRatio == null ? point : {
    x: pitchPixel(point.x, pixelRatio), y: pitchPixel(point.y, pixelRatio),
  };
  const at = (u: number, v: number) => snapped(projected(u, v));
  const segment = (u1: number, v1: number, u2: number, v2: number): DrawnSegment => {
    const a = at(u1, v1);
    const b = at(u2, v2);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };
  const box = (halfWidthU: number, depthV: number, far: boolean): DrawnSegment[] => {
    const edge = far ? 0 : 100;
    const inner = far ? depthV : 100 - depthV;
    return [
      segment(50 - halfWidthU, edge, 50 - halfWidthU, inner),
      segment(50 - halfWidthU, inner, 50 + halfWidthU, inner),
      segment(50 + halfWidthU, inner, 50 + halfWidthU, edge),
    ];
  };

  /**
   * **The owner's reference, 2026-09-15 — a football-manager team screen.** Measured from it: the
   * far edge is 0.72 of the near edge and the far half takes ~42% of the height (exactly `1/z` at
   * 0.72); the surface is one flat dark fill with no stripes; lines are thin and quiet; and it is the
   * small marks — corner arcs, the penalty "D"s, a centre circle across halfway — that make it read
   * as a pitch. One stripe covers the whole surface so the trapezoid fill stays a single shape.
   */
  const farLeft = at(0, 0);
  const farRight = at(100, 0);
  const nearLeft = at(0, 100);
  const nearRight = at(100, 100);
  const stripes = [{
    top: farLeft.y,
    height: nearLeft.y - farLeft.y,
    centreX: width / 2,
    topWidth: farRight.x - farLeft.x,
    bottomWidth: nearRight.x - nearLeft.x,
  }];

  const U = (metres: number) => (metres / 68) * 100;
  const V = (metres: number) => (metres / 105) * 100;
  const PENALTY_HALF_U = U(40.3) / 2;
  const PENALTY_DEPTH_V = V(16.5);
  const GOAL_HALF_U = U(18.3) / 2;
  const GOAL_DEPTH_V = V(5.5);

  /** Subdivide in screen space: <=3pt chords and <=0.15pt sag.
   * Tiny corner arcs use very few Views; larger centre/penalty curves get the budget.
   * Eight seed spans and a depth limit bound even pathological layout sizes to 512 chords/arc.
   */
  const arc = (cu: number, cv: number, radiusMetres: number, from: number, to: number) => {
    const out: DrawnSegment[] = [];
    const point = (t: number) => projected(cu + U(radiusMetres) * Math.cos(t), cv + V(radiusMetres) * Math.sin(t));
    const split = (t1: number, t2: number, a: ReturnType<typeof point>, b: ReturnType<typeof point>, depth: number) => {
      const middle = (t1 + t2) / 2, m = point(middle);
      const chord = Math.hypot(b.x - a.x, b.y - a.y);
      const sag = Math.hypot(m.x - (a.x + b.x) / 2, m.y - (a.y + b.y) / 2);
      if (depth < 6 && (chord > 3 || sag > 0.15)) {
        split(t1, middle, a, m, depth + 1);
        split(middle, t2, m, b, depth + 1);
      } else {
        // Keep continuous curve vertices for antialiasing: quantising every 3pt chord
        // makes a staircase. The stage size and stroke dimensions are pixel-aligned.
        out.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      }
    };
    for (let index = 0; index < 8; index += 1) {
      const t1 = from + (to - from) * index / 8, t2 = from + (to - from) * (index + 1) / 8;
      split(t1, t2, point(t1), point(t2), 0);
    }
    return out;
  };

  // Exact circle/box intersections avoid the missing end portions of the old filtered arc.
  const penaltyAngle = Math.asin((16.5 - 11) / 9.15);

  return {
    stripes,
    segments: [
      segment(0, 0, 100, 0),
      segment(100, 0, 100, 100),
      segment(100, 100, 0, 100),
      segment(0, 100, 0, 0),
      segment(0, 50, 100, 50),
      ...box(PENALTY_HALF_U, PENALTY_DEPTH_V, true),
      ...box(GOAL_HALF_U, GOAL_DEPTH_V, true),
      ...box(PENALTY_HALF_U, PENALTY_DEPTH_V, false),
      ...box(GOAL_HALF_U, GOAL_DEPTH_V, false),
      ...arc(50, 50, 9.15, 0, Math.PI * 2),
      // The "D": the part of the penalty-spot circle outside each box.
      ...arc(50, V(11), 9.15, penaltyAngle, Math.PI - penaltyAngle),
      ...arc(50, 100 - V(11), 9.15, Math.PI + penaltyAngle, Math.PI * 2 - penaltyAngle),
      // Corner arcs, a metre in from each corner.
      ...arc(0, 0, 1, 0, Math.PI / 2),
      ...arc(100, 0, 1, Math.PI / 2, Math.PI),
      ...arc(100, 100, 1, Math.PI, Math.PI * 1.5),
      ...arc(0, 100, 1, Math.PI * 1.5, Math.PI * 2),
    ],
    spots: [at(50, 50)],
  };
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
  angled = true,
): AngledBand {
  /**
   * **Each side is seen from its own goal.** Team B's bands live in the upper half (`2..49`) and
   * team A's in the lower (`51..98`); feeding B's numbers through A's mapping clamped every one of
   * them to zero, which collapsed all four away drop targets onto the far edge. The two edges of a
   * band also swap under that mirror, so they are ordered after projection rather than assumed.
   */
  const first = projectedMarkerPoint({ xPercent: 50, yPercent: topPercent }, team, angled, true);
  const second = projectedMarkerPoint({ xPercent: 50, yPercent: topPercent + heightPercent }, team, angled, true);
  const top = first.yPercent <= second.yPercent ? first : second;
  const bottom = first.yPercent <= second.yPercent ? second : first;
  // Screen depth is linear in 1/z, so the width at the band's screen middle is linear too.
  const middleDepth = (top.yPercent + bottom.yPercent) / 200;
  const width = angled ? FAR_EDGE_WIDTH + (1 - FAR_EDGE_WIDTH) * middleDepth : 1;
  return {
    topPercent: top.yPercent,
    heightPercent: Math.max(0, bottom.yPercent - top.yPercent),
    leftPercent: 50 - (width * 100) / 2,
    widthPercent: width * 100,
  };
}
