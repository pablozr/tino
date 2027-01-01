import type { CalibrationResponse } from "@tino/core";
import { CALIBRATION } from "@tino/core/calibration/calibration.schema.ts";
import { useLanguage } from "../language/language.ts";
import styles from "./CalibrationBlock.module.css";
import { trailMessages } from "./messages.ts";

/** Quanto o aluno lembra depois de uma semana ou mais sem ver o cartão. */
export function RecallBlock({ recall: { graded, right } }: { recall: CalibrationResponse["delayedRecall"] }) {
  const text = trailMessages[useLanguage()];
  if (graded === 0) return null;
  return (
    <section aria-label={text.recallTitle}>
      <div className={styles.head}>
        <h3 className={styles.title}>{text.recallTitle}</h3>
        <span className={styles.window}>{text.calibrationWindow(CALIBRATION.windowDays)}</span>
      </div>
      <p className={styles.recall}>{text.recallRate(Math.round((right / graded) * 100), right, graded)}</p>
      <p className={styles.hint}>{text.recallText}</p>
    </section>
  );
}
