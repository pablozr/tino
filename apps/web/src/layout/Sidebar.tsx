import { routeHref } from "../app/routes.ts";
import { useRoute } from "../app/useRoute.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./Sidebar.module.css";
import { SidebarCourse } from "./SidebarCourse.tsx";
import { useOverview } from "./useOverview.ts";

export function Sidebar({ connected }: { connected: boolean }) {
  const route = useRoute();
  const overview = useOverview().data;
  const nav = [
    { screen: "tutor", label: "Conversa", icon: "tutor", count: undefined },
    { screen: "today", label: "Hoje", icon: "today", count: overview?.todayRemaining },
    { screen: "board", label: "Quadro", icon: "board", count: overview?.boardPending },
  ] as const;

  return (
    <nav aria-label="Principal" className={styles.sidebar}>
      <div className={styles.brand}>
        <Icon name="logo" />
        Tino
      </div>
      {nav.map((item) => (
        <a
          key={item.screen}
          href={routeHref({ screen: item.screen })}
          aria-current={route.screen === item.screen ? "page" : undefined}
          className={styles.item}
        >
          <Icon name={item.icon} />
          {item.label}
          {item.count ? <span className={styles.count}>{item.count}</span> : null}
        </a>
      ))}
      {overview && overview.courses.length > 0 ? <span className={styles.section}>Estudos</span> : null}
      {overview?.courses.map((course) => <SidebarCourse key={course.id} course={course} current={(route.screen === "study" || route.screen === "lesson" || route.screen === "review") && route.courseId === course.id} />)}
      <div className={styles.spacer} />
      {connected ? null : (
        <p role="status" className={styles.offline}>
          Reconectando ao servidor
        </p>
      )}
    </nav>
  );
}
