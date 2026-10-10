import styles from "./home-atmosphere.module.css";

/**
 * **The home page background: an aurora of floodlight colour (owner, 2026-10-10).** The owner rejected
 * the line-drawn pitch twice and then a field of dots, and chose this from three candidates: three
 * large, blurred lights in the brand greens and a teal, drifting slowly. No shapes or lines, so nothing
 * competes with the text; still under reduced motion.
 */
export function HomeAtmosphere() {
  return (
    <div className={styles.atmosphere} aria-hidden="true">
      <span className={styles.light} />
      <span className={styles.light} />
      <span className={styles.light} />
    </div>
  );
}
