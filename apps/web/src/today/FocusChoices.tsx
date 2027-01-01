import type { OverviewCourse } from "@tino/core";
import { ApiError } from "../api/client.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { todayMessages } from "./messages.ts";
import styles from "./TodayScreen.module.css";
import { useFocusCourse } from "./useFocusCourse.ts";

/** Os estudos que podem receber o foco, em linhas; escolher um já troca. */
export function FocusChoices({ studies, onChosen }: { studies: OverviewCourse[]; onChosen?: () => void }) {
  const text = todayMessages[useLanguage()];
  const focus = useFocusCourse();
  return (
    <>
      {studies.length > 0 ? (
        <ul aria-label={text.yourStudies} className={styles.studies}>
          {studies.map((course) => (
            <li key={course.id}>
              <button
                type="button"
                aria-disabled={focus.isPending || undefined}
                onClick={() => {
                  if (!focus.isPending) focus.mutate(course.id, { onSuccess: () => onChosen?.() });
                }}
              >
                <span lang={contentLang(course.title, ...course.lessons.map((lesson) => lesson.title))}>{course.title}</span>{" "}
                <span className={styles.count}>{text.focusProgress(course.done, course.total)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {focus.isError ? (
        <p role="alert" className={styles.failure}>
          {focus.error instanceof ApiError && focus.error.code ? focus.error.message : text.focusError}
        </p>
      ) : null}
    </>
  );
}
