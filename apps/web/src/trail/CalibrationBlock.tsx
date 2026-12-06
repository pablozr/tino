import type { Calibration, TrailUnit } from "@tino/core";
import { CALIBRATION, CONFIDENCE_LABEL } from "@tino/core/calibration/calibration.schema.ts";
import styles from "./CalibrationBlock.module.css";

export function CalibrationBlock({ calibration, units }: { calibration: Calibration; units: TrailUnit[] }) {
  const levels = calibration.levels.filter((level) => level.graded > 0);
  if (levels.length === 0) return null;
  const nodes = units.flatMap((unit) => unit.nodes);
  return (
    <section aria-label="Certeza x acerto" className={styles.block}>
      <div className={styles.head}>
        <h2 className={styles.title}>Certeza x acerto</h2>
        <span className={styles.window}>últimos {CALIBRATION.windowDays} dias</span>
      </div>
      <ul className={styles.list}>
        {levels.map((level) => (
          <li key={level.confidence} className={styles.item}>
            <div className={styles.row}>
              <span className={styles.label}>{CONFIDENCE_LABEL[level.confidence]}</span>
              <span className={styles.rate}>
                acerta {Math.round((level.right / level.graded) * 100)}% ({level.right} de {level.graded})
              </span>
            </div>
          </li>
        ))}
      </ul>
      {calibration.overconfident.length > 0 ? (
        <>
          <h3 className={styles.subtitle}>Tinha certeza e errou</h3>
          <ul className={styles.list}>
            {calibration.overconfident.map(({ concept, count }) => (
              <li key={concept} className={styles.item}>
                <div className={styles.row}>
                  <span className={styles.label}>{nodes.find((node) => node.id === concept)?.label ?? concept}</span>
                  <span className={styles.count}>{count === 1 ? "1 vez" : `${count} vezes`}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
