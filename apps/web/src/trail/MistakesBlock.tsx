import type { RecurringMistake } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { trailMessages } from "./messages.ts";
import styles from "./MistakesBlock.module.css";

export function MistakesBlock({
  courseId,
  mistakes,
  lessons,
}: {
  courseId: string;
  mistakes: RecurringMistake[];
  lessons: { id: string; title: string }[];
}) {
  const text = trailMessages[useLanguage()];
  if (mistakes.length === 0) return null;
  return (
    <section aria-label={text.mistakesLabel}>
      <div className={styles.head}>
        <h3 className={styles.title}>{text.mistakesTitle}</h3>
        <span className={styles.window}>{text.mistakesWindow}</span>
      </div>
      <ul className={styles.list}>
        {mistakes.map((mistake) => {
          const lessonId = mistake.lessons[0]?.lessonId;
          return (
            <li key={mistake.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.label}>{mistake.label}</span>
                <span className={styles.count}>{text.times(mistake.count)}</span>
              </div>
              {lessonId ? (
                <a href={routeHref({ screen: "lesson", courseId, lessonId })} className={styles.link}>
                  {lessons.find((lesson) => lesson.id === lessonId)?.title ?? lessonId}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
