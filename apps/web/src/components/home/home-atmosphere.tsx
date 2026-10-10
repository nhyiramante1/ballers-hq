import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import styles from "./home-atmosphere.module.css";

/** Phone keeps the established still. Wide screens get a restrained, motion-safe floodlit pitch. */
export function HomeAtmosphere() {
  return (
    <div className={styles.atmosphere} aria-hidden="true">
      {/* text-border names the theme token the backdrop guard checks; the module sets the same colour. */}
      <PitchBackdrop className={`${styles.pitch} text-border`} />
    </div>
  );
}
