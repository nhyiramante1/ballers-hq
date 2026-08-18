/**
 * The squad surface's rules — **now in `@campus-ball/shared/squad`, and re-exported here.**
 *
 * They lived in this file when only the phone had a squad surface. CV-68 gives the web one, and
 * the three rules are pure functions over contract types with no platform in them — so they
 * moved rather than being copied. **A second copy is precisely CV-49, and CV-64 spent today
 * removing the last one.**
 *
 * Kept as a re-export rather than deleted so the screen's imports stay pointed at the layer they
 * belong to: `@/view-models` is where this app looks for decisions, and rewriting every call site
 * to reach into the package directly would trade one kind of churn for another.
 */
export {
  markJoined,
  orderMySquads,
  squadNameRefusal,
  type SquadSearchRow,
} from '@campus-ball/shared/squad';
