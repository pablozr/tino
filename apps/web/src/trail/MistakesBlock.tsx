import type { RecurringMistake, TrailUnit } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useLanguage } from "../language/language.ts";
import { trailMessages } from "./messages.ts";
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
  const text = trailMessages[useLanguage()];
  const { lang } = useContentTags();
  if (mistakes.length === 0) return null;
  return (
    <section aria-label={text.mistakesLabel} className={styles.block}>
      <div className={styles.head}>
        <h2 className={styles.title}>{text.mistakesTitle}</h2>
        <span className={styles.window}>{text.mistakesWindow}</span>
      </div>
      <ul className={styles.list}>
        {mistakes.map((mistake) => {
          const lessonId = mistake.lessons[0]?.lessonId;
          const unitTitle = units.find((unit) => unit.lessonId === lessonId)?.title;
          return (
            <li key={mistake.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.label} lang={lang(mistake.label)}>{mistake.label}</span>
                <span className={styles.count}>{text.times(mistake.count)}</span>
              </div>
              {lessonId ? (
                <a href={routeHref({ screen: "lesson", courseId, lessonId })} className={styles.link} lang={lang(unitTitle ?? "")}>
                  {unitTitle ?? lessonId}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
