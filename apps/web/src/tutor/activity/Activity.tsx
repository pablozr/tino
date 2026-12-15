import type { ActivityStep, StepKind } from "@tino/core";
import { useEffect, useState } from "react";
import { useLanguage } from "../../language/language.ts";
import type { icons } from "../../ui/icons.data.ts";
import { Icon } from "../../ui/Icon.tsx";
import { tutorMessages } from "../messages.ts";
import styles from "./Activity.module.css";
import { activitySummary, stepDuration } from "./activity-summary.ts";

const kindIcons: Record<StepKind, keyof typeof icons> = { read: "lesson", search: "book", write: "note", web: "link", other: "circle" };

type Step = Omit<ActivityStep, "ok" | "ms"> & Partial<Pick<ActivityStep, "ok" | "ms">>;

/** Bloco do turno: aberto e vivo enquanto ocupado; depois recolhido em "Pensou por N s · …". */
export function Activity({ steps, thinking, ms, busy, startedAt }: { steps: Step[]; thinking: string; ms: number; busy: boolean; startedAt: number }) {
  const language = useLanguage();
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!busy) return;
    const tick = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(tick);
  }, [busy, startedAt]);

  return (
    <details key={busy ? "live" : "done"} className={styles.activity} open={busy}>
      <summary>
        {busy ? <span className={styles.spin} /> : <Icon name="think" />}
        {busy ? <span className={styles.shimmer}>{tutorMessages[language].activity.thinking}</span> : <span>{activitySummary({ ms, steps }, language)}</span>}
        {busy ? <span className={styles.clock}>{elapsed} s</span> : null}
        <Icon name="chevron" className={styles.chev} />
      </summary>
      <div className={styles.steps}>
        {thinking ? <p className={styles.think}>{thinking}</p> : null}
        {steps.map((step, index) => (
          <div key={index} className={styles.step} data-failed={step.ok === false ? "" : undefined}>
            <span className={styles.icon}>
              <Icon name={kindIcons[step.kind]} />
            </span>
            <span>
              {step.label}
              {step.detail ? <small className={styles.detail}>{step.detail}</small> : null}
            </span>
            <span className={styles.ms}>{step.ms === undefined ? <span className={styles.spin} /> : stepDuration(step.ms, language)}</span>
          </div>
        ))}
      </div>
    </details>
  );
}
