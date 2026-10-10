import { PitchBackdrop } from "@/components/brand/pitch-backdrop";
import styles from "./home-atmosphere.module.css";

/** Phone keeps the established still. Wide screens get a restrained, motion-safe floodlit pitch. */
export function HomeAtmosphere() {
  return (
    <div className={styles.atmosphere} aria-hidden="true">
      <PitchBackdrop className={styles.pitch} />
    </div>
  );
}
