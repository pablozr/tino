import type { OverviewCourse } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./StudyAside.module.css";

export function StudyAside({ course }: { course: OverviewCourse }) {
  return (
    <aside aria-label="Estudo" className={styles.aside}>
      <div className={styles.header}>
        <span className={styles.label}>Aulas</span>
        <a href={routeHref({ screen: "trail", courseId: course.id })} className={styles.trail}>
          Trilha
        </a>
        <span className={styles.number}>
          {course.done} de {course.total}
        </span>
      </div>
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
            <span className={styles.tag}>planejada</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
