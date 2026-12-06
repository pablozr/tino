import type { RecurringMistake, TrailUnit } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import styles from "./MistakesBlock.module.css";

export function MistakesBlock({
  courseId,
  mistakes,
  units,
}: {
  courseId: string;
  mistakes: RecurringMistake[];
  units: TrailUnit[];
}) {
  if (mistakes.length === 0) return null;
  return (
    <section aria-label="Erros frequentes" className={styles.block}>
      <div className={styles.head}>
        <h2 className={styles.title}>Erros frequentes</h2>
        <span className={styles.window}>últimos 60 dias</span>
      </div>
      <ul className={styles.list}>
        {mistakes.slice(0, 5).map((mistake) => {
          const lessonId = mistake.lessons[0]?.lessonId;
          return (
            <li key={mistake.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.label}>{mistake.label}</span>
                <span className={styles.count}>{mistake.count} vezes</span>
              </div>
              {lessonId ? (
                <a href={routeHref({ screen: "lesson", courseId, lessonId })} className={styles.link}>
                  {units.find((unit) => unit.lessonId === lessonId)?.title ?? lessonId}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
