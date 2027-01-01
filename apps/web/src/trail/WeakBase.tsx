import type { CourseEvidence } from "@tino/core";
import { useId } from "react";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { trailMessages } from "./messages.ts";
import styles from "./WeakBase.module.css";

type WeakBaseProps = { courseId: string; base: NonNullable<CourseEvidence["weakBase"]>; nextTitle: string; courseText: string[]; reviewToday: boolean };

/** O que vale rever antes da próxima aula. É só um aviso: a próxima aula continua aberta. */
export function WeakBase({ courseId, base, nextTitle, courseText, reviewToday }: WeakBaseProps) {
  const text = trailMessages[useLanguage()];
  const textId = useId();
  return (
    <div className={styles.weak}>
      <p id={textId}>
        {text.weak.before} “<span lang={contentLang(nextTitle, ...courseText)}>{nextTitle}</span>”, {text.weak.review} “
        <span lang={contentLang(base.title, ...courseText)}>{base.title}</span>”: {text.weak.why[base.reason]} {text.weak.dependents(base.dependents)}.
      </p>
      <a href={routeHref({ screen: reviewToday ? "review" : "lesson", courseId, lessonId: base.lessonId })} aria-describedby={textId}>
        {reviewToday ? text.review : text.openLesson}
      </a>
    </div>
  );
}
