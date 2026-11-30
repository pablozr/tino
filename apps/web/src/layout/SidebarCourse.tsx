import type { OverviewCourse } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./Sidebar.module.css";

export function SidebarCourse({ course }: { course: OverviewCourse }) {
  const target = course.next ?? course.lessons[0];
  return (
    <a
      href={routeHref(target ? { screen: "lesson", courseId: course.id, lessonId: target.id } : { screen: "tutor" })}
      className={`${styles.item} ${styles.course}`}
    >
      <Icon name="book" className={styles.courseIcon} />
      <span className={styles.courseTitle}>{course.title}</span>
      <span className={styles.count}>
        {course.done}/{course.total}
      </span>
    </a>
  );
}
