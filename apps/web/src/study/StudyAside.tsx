import type { OverviewCourse } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { studyMessages } from "./messages.ts";
import styles from "./StudyAside.module.css";

export function StudyAside({ course }: { course: OverviewCourse }) {
  const text = studyMessages[useLanguage()];
  return (
    <aside aria-label={text.title} className={styles.aside}>
      <div className={styles.header}>
        <span className={styles.label}>{text.lessons}</span>
        <a href={routeHref({ screen: "trail", courseId: course.id })} className={styles.trail}>
          {text.trail}
        </a>
        <span className={styles.number}>
          {text.progress(course.done, course.total)}
        </span>
      </div>
      {course.lessons.length === 0 && course.planned.length === 0 ? (
        <div className={styles.empty}>
          <p>{text.emptyPlan}</p>
          <Button variant="primary" onClick={() => document.getElementById("message-input")?.focus()}>{text.writeRequest}</Button>
        </div>
      ) : null}
      <ul className={styles.list}>
        {course.lessons.map((lesson) => (
          <li key={lesson.id}>
            <a href={routeHref({ screen: "lesson", courseId: course.id, lessonId: lesson.id })} className={styles.lesson}>
              <Icon name={course.completed.includes(lesson.id) ? "check" : course.next?.id === lesson.id ? "circleProgress" : "circle"} />
              {lesson.title}
            </a>
          </li>
        ))}
        {course.planned.map((item) => (
          <li key={item.id} className={styles.planned}>
            <Icon name="circle" />
            {item.title}
            <span className={styles.tag}>{text.planned}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
