import { useState } from "react";
import { routeHref } from "../app/routes.ts";
import { useRoute } from "../app/useRoute.ts";
import { BrandMark } from "../ui/BrandMark.tsx";
import { Icon } from "../ui/Icon.tsx";
import { CollapsibleNav } from "./CollapsibleNav.tsx";
import { PrivacyNotice } from "./PrivacyNotice.tsx";
import styles from "./Sidebar.module.css";
import { SidebarCourse } from "./SidebarCourse.tsx";
import { arrangeStudies, plural } from "./studies.ts";
import { useArchiveStudy } from "./useArchiveStudy.ts";
import { useOverview } from "./useOverview.ts";

export function Sidebar({ connected }: { connected: boolean }) {
  const route = useRoute();
  const overview = useOverview().data;
  const archive = useArchiveStudy();
  const [showAll, setShowAll] = useState(false);
  const now = new Date();
  const openCourseId = route.screen === "study" || route.screen === "lesson" || route.screen === "review" ? route.courseId : null;
  const openLessonId = route.screen === "study" ? route.lesson : route.screen === "lesson" || route.screen === "review" ? route.lessonId : undefined;
  const { visible, hidden, archived } = arrangeStudies(overview?.courses ?? [], openCourseId);
  const renderStudy = (course: (typeof visible)[number]) => (
    <SidebarCourse
      key={course.id}
      course={course}
      current={course.id === openCourseId}
      lessonId={openLessonId}
      now={now}
      onArchive={(next) => archive.mutate({ courseId: course.id, archived: next })}
    />
  );
  const nav = [
    { screen: "tutor", label: "Conversa", icon: "tutor", count: undefined, countWords: ["", ""] },
    { screen: "today", label: "Hoje", icon: "today", count: overview?.todayRemaining, countWords: ["restante", "restantes"] },
    { screen: "board", label: "Quadro", icon: "board", count: overview?.boardPending, countWords: ["pendente", "pendentes"] },
  ] as const;

  return (
    <CollapsibleNav label="Principal" className={styles.sidebar}>
      <div className={styles.brand}>
        <BrandMark />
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
          {item.count ? (
            <>
              <span className={styles.count} aria-hidden="true">
                {item.count}
              </span>
              <span className="sr-only">, {plural(item.count, item.countWords[0], item.countWords[1])}</span>
            </>
          ) : null}
        </a>
      ))}
      {overview && overview.courses.length > 0 ? <span className={styles.section}>Estudos</span> : null}
      {visible.map(renderStudy)}
      {hidden.length > 0 && showAll ? hidden.map(renderStudy) : null}
      {hidden.length > 0 ? (
        <button type="button" className={styles.showMore} onClick={() => setShowAll((value) => !value)}>
          {showAll ? "Mostrar menos" : `Mais ${hidden.length} estudos`}
        </button>
      ) : null}
      {archived.length > 0 ? (
        <details className={styles.archived} open={archived.some((course) => course.id === openCourseId) || undefined}>
          <summary>
            <Icon name="chevron" className={styles.chevron} />
            Arquivados · {archived.length}
          </summary>
          {archived.map(renderStudy)}
        </details>
      ) : null}
      <div className={styles.spacer} />
      <a
        href={routeHref({ screen: "settings" })}
        aria-current={route.screen === "settings" ? "page" : undefined}
        className={styles.item}
      >
        <Icon name="settings" />
        Configurações
      </a>
      <PrivacyNotice />
      {connected ? null : (
        <p role="status" className={styles.offline}>
          Reconectando ao servidor
        </p>
      )}
    </CollapsibleNav>
  );
}
