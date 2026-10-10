import type { CSSProperties } from "react";

import styles from "./home-atmosphere.module.css";

/**
 * **The home page background: pledges filling up, not a drawn pitch (owner, 2026-10-10).** The owner
 * rejected the line-drawn pitch twice ("isn't good"; "the badly drawn pitch"). This is the product's
 * own idea instead: a quiet field of faint dots where ten light up one by one, like pledges reaching
 * the number, all glow for a moment ("the match is on"), then fade and start again. Two soft floodlight
 * glows drift behind it. Low contrast so the text stays readable; still under reduced motion.
 */
const COLUMNS = 8;
const ROWS = 6;
/** The ten dots that fill, in the order they light: scattered, like people answering a group chat. */
const PLEDGE_ORDER = [27, 12, 36, 5, 44, 19, 30, 9, 40, 22];
/** One cycle: ten pledges, a hold while the match is on, then the reset. */
const CYCLE_SECONDS = 14;
const STEP_SECONDS = 0.7;

export function HomeAtmosphere() {
  return (
    <div className={styles.atmosphere} aria-hidden="true">
      <div className={styles.field}>
        {Array.from({ length: COLUMNS * ROWS }, (_, index) => {
          const order = PLEDGE_ORDER.indexOf(index);
          const style =
            order === -1
              ? undefined
              : ({
                  "--pledge-delay": `${order * STEP_SECONDS}s`,
                  "--pledge-cycle": `${CYCLE_SECONDS}s`,
                } as CSSProperties);
          return (
            <span
              key={index}
              className={order === -1 ? styles.dot : `${styles.dot} ${styles.pledge}`}
              style={style}
            />
          );
        })}
      </div>
    </div>
  );
}
