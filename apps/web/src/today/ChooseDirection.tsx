import type { OverviewCourse } from "@tino/core";
import { type RefObject, useId, useRef, useState } from "react";
import { ApiError } from "../api/client.ts";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { arrangeStudies } from "../layout/studies.ts";
import { Button } from "../ui/Button.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { todayMessages } from "./messages.ts";
import styles from "./TodayScreen.module.css";
import { useFocusCourse } from "./useFocusCourse.ts";

/** Sem passo no estudo em foco: escolher outro estudo ou levar um pedido novo para a conversa. */
export function ChooseDirection({
  finished,
  courses,
  headingRef,
  freeDay,
}: {
  /** O estudo em foco que acabou; `null` quando não há foco. */
  finished: { id: string; title: string; total: number } | null;
  courses: OverviewCourse[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  freeDay: boolean;
}) {
  const text = todayMessages[useLanguage()];
  const focus = useFocusCourse();
  const [subject, setSubject] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  // Estudo terminado em foco só traria esta tela de volta.
  const studies = arrangeStudies(courses, null, Infinity).visible.filter((course) => course.id !== finished?.id && (course.total === 0 || course.done < course.total));

  function learn() {
    const asked = subject.trim();
    if (!asked) {
      field.current?.focus();
      return;
    }
    location.hash = routeHref({ screen: "tutor", draft: text.learnDraft(asked) });
  }

  useHotkey(["Enter"], (event) => {
    event.preventDefault();
    if (!event.repeat) learn();
  });

  return (
    <section aria-label={text.title} className={styles.now}>
      <h2 ref={headingRef} tabIndex={-1} className={styles.title}>
        {finished ? (
          <>
            {text.finishedTitle} <span lang={contentLang(finished.title)}>{finished.title}</span>
          </>
        ) : studies.length > 0 ? (
          text.chooseTitle
        ) : (
          text.firstTitle
        )}
      </h2>
      <div className={styles.reason}>
        {freeDay ? <p>{text.freeDay}.</p> : null}
        <p>{finished ? text.reasons.finished(finished.total) : courses.length > 0 ? text.reasons.noFocus : text.reasons.firstTime}</p>
      </div>
      {studies.length > 0 ? (
        <ul aria-label={text.yourStudies} className={styles.studies}>
          {studies.map((course) => (
            <li key={course.id}>
              <button
                type="button"
                aria-disabled={focus.isPending || undefined}
                onClick={() => {
                  if (!focus.isPending) focus.mutate(course.id);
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
      <form
        className={styles.learn}
        onSubmit={(event) => {
          event.preventDefault();
          learn();
        }}
      >
        <label htmlFor={fieldId}>{text.learnLabel}</label>
        <input
          ref={field}
          id={fieldId}
          value={subject}
          maxLength={300}
          autoComplete="off"
          placeholder={text.learnPlaceholder}
          aria-describedby={`${fieldId}-hint`}
          onChange={(event) => setSubject(event.target.value)}
        />
        <p id={`${fieldId}-hint`} className={styles.hint}>
          {text.learnHint}
        </p>
        <div className={styles.actions}>
          <Button type="submit" variant={freeDay ? "outline" : "primary"} aria-keyshortcuts="Enter">
            {text.learnAction} <Kbd hidden>Enter</Kbd>
          </Button>
        </div>
      </form>
    </section>
  );
}
