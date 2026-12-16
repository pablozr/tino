import type { Calibration, TrailUnit } from "@tino/core";
import { CALIBRATION } from "@tino/core/calibration/calibration.schema.ts";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useLanguage } from "../language/language.ts";
import styles from "./CalibrationBlock.module.css";
import { trailMessages } from "./messages.ts";

export function CalibrationBlock({ calibration, units }: { calibration: Calibration; units: TrailUnit[] }) {
  const text = trailMessages[useLanguage()];
  const { lang } = useContentTags();
  const levels = calibration.levels.filter((level) => level.graded > 0);
  if (levels.length === 0) return null;
  const nodes = units.flatMap((unit) => unit.nodes);
  return (
    <section aria-label={text.calibrationLabel} className={styles.block}>
      <div className={styles.head}>
        <h2 className={styles.title}>{text.calibrationTitle}</h2>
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
          <h3 className={styles.subtitle}>{text.overconfident}</h3>
          <ul className={styles.list}>
            {calibration.overconfident.map(({ concept, count }) => {
              const label = nodes.find((node) => node.id === concept)?.label ?? concept;
              return (
                <li key={concept} className={styles.item}>
                  <div className={styles.row}>
                    <span className={styles.label} lang={lang(label)}>{label}</span>
                    <span className={styles.count}>{text.times(count)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}
