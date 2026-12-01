import type { OverviewCourse } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./Sidebar.module.css";

export function SidebarCourse({ course, current }: { course: OverviewCourse; current: boolean }) {
  return (
    <a
      href={routeHref({ screen: "study", courseId: course.id })}
      aria-current={current ? "page" : undefined}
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
