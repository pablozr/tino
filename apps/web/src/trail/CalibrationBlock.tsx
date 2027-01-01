import type { Calibration, TrailUnit } from "@tino/core";
import { CALIBRATION } from "@tino/core/calibration/calibration.schema.ts";
import { useLanguage } from "../language/language.ts";
import styles from "./CalibrationBlock.module.css";
import { trailMessages } from "./messages.ts";

export function CalibrationBlock({ calibration, units }: { calibration: Calibration; units: TrailUnit[] }) {
  const text = trailMessages[useLanguage()];
  const levels = calibration.levels.filter((level) => level.graded > 0);
  if (levels.length === 0) return null;
  const nodes = units.flatMap((unit) => unit.nodes);
  return (
    <section aria-label={text.calibrationLabel}>
      <div className={styles.head}>
        <h3 className={styles.title}>{text.calibrationTitle}</h3>
        <span className={styles.window}>{text.calibrationWindow(CALIBRATION.windowDays)}</span>
      </div>
      <ul className={styles.list}>
        {levels.map((level) => (
          <li key={level.confidence} className={styles.item}>
            <div className={styles.row}>
              <span className={styles.label}>{text.confidence[level.confidence]}</span>
              <span className={styles.rate}>
                {text.rate(Math.round((level.right / level.graded) * 100), level.right, level.graded)}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {calibration.overconfident.length > 0 ? (
        <>
          <h4 className={styles.subtitle}>{text.overconfident}</h4>
          <ul className={styles.list}>
            {calibration.overconfident.map(({ concept, count }) => (
              <li key={concept} className={styles.item}>
                <div className={styles.row}>
                  <span className={styles.label}>{nodes.find((node) => node.id === concept)?.label ?? concept}</span>
                  <span className={styles.count}>{text.times(count)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
