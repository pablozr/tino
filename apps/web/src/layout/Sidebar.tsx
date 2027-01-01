import { useRef, useState } from "react";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { useRoute } from "../app/useRoute.ts";
import { useMessages } from "../language/language.ts";
import { BrandMark } from "../ui/BrandMark.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { CollapsibleNav } from "./CollapsibleNav.tsx";
import { layoutMessages } from "./messages.ts";
import { PrivacyNotice } from "./PrivacyNotice.tsx";
import styles from "./Sidebar.module.css";
import { SidebarCourse } from "./SidebarCourse.tsx";
import { arrangeStudies, neighbourAfterRemoval } from "./studies.ts";
import { useArchiveStudy } from "./useArchiveStudy.ts";
import { useOverview } from "./useOverview.ts";

export function Sidebar({ connected, onSearch }: { connected: boolean; onSearch: () => void }) {
  const text = useMessages(layoutMessages);
  const route = useRoute();
  const overview = useOverview().data;
  const archive = useArchiveStudy();
  const [showAll, setShowAll] = useState(false);
  const now = new Date();
  const openCourseId = route.screen === "study" || route.screen === "lesson" || route.screen === "review" ? (route.courseId ?? null) : null;
  const openLessonId = route.screen === "study" ? route.lesson : route.screen === "lesson" || route.screen === "review" ? route.lessonId : undefined;
  const { visible, hidden, archived } = arrangeStudies(overview?.courses ?? [], openCourseId);
  const studiesTitle = useRef<HTMLSpanElement>(null);
  // Card 263 (WCAG 2.4.3): o estudo arquivado (ou desarquivado) sai da lista em que estava, e o foco iria para o body.
  // Ele vai para o estudo seguinte da mesma lista, o anterior se era o último, ou o título "Estudos" se a lista esvaziou.
  const moveFocusFrom = (course: (typeof visible)[number]) => {
    const shown = course.archived ? archived : [...visible, ...(showAll ? hidden : [])];
    const target = neighbourAfterRemoval(
      shown.map((item) => item.id),
      course.id,
    );
    const nav = studiesTitle.current?.closest("nav");
    const link = target ? nav?.querySelector<HTMLElement>(`a[href="${routeHref({ screen: "study", courseId: target })}"]`) : null;
    (link ?? studiesTitle.current)?.focus();
  };
  const renderStudy = (course: (typeof visible)[number]) => (
    <SidebarCourse
      key={course.id}
      course={course}
      current={course.id === openCourseId}
      lessonId={openLessonId}
      now={now}
      onArchive={(next) => {
        moveFocusFrom(course);
        archive.mutate({ courseId: course.id, archived: next });
      }}
    />
  );
  const nav = [
    { screen: "today", count: overview?.todayRemaining, spokenCount: text.nav.todayRemaining },
    { screen: "tutor", count: undefined, spokenCount: undefined },
  ] as const;
  const saved = overview?.boardPending;

  return (
    <CollapsibleNav label={text.nav.label} className={styles.sidebar}>
      <div className={styles.brand}>
        <BrandMark />
        Tino
      </div>
      <button type="button" className={styles.search} aria-haspopup="dialog" aria-keyshortcuts="Control+K" onClick={onSearch}>
        <Icon name="search" />
        {text.nav.search}
        <Kbd hidden>Ctrl K</Kbd>
      </button>
      {nav.map((item) => (
        <a
          key={item.screen}
          href={routeHref({ screen: item.screen })}
          aria-current={route.screen === item.screen ? "page" : undefined}
          className={styles.item}
        >
          <Icon name={item.screen} />
          {text.screens[item.screen]}
          {item.count ? (
            <>
              <span className={styles.count} aria-hidden="true">
                {item.count}
              </span>
              <span className="sr-only">, {item.spokenCount(item.count)}</span>
            </>
          ) : null}
        </a>
      ))}
      {overview ? (
        <span ref={studiesTitle} className={styles.section} tabIndex={-1}>
          {text.nav.studies}
        </span>
      ) : null}
      {overview && visible.length === 0 ? (
        <div className={styles.noStudies}>
          <EmptyState compact href={routeHref({ screen: "tutor" })} action={text.nav.createStudy}>
            {archived.length ? text.nav.allArchived : text.nav.noStudies}
          </EmptyState>
        </div>
      ) : null}
      {visible.map(renderStudy)}
      {hidden.length > 0 && showAll ? hidden.map(renderStudy) : null}
      {hidden.length > 0 ? (
        <button type="button" className={styles.showMore} onClick={() => setShowAll((value) => !value)}>
          {showAll ? text.nav.showLess : text.nav.showMore(hidden.length)}
        </button>
      ) : null}
      {archived.length > 0 ? (
        <details className={styles.archived} open={archived.some((course) => course.id === openCourseId) || undefined}>
          <summary>
            <Icon name="chevron" className={styles.chevron} />
            {text.nav.archived(archived.length)}
          </summary>
          {archived.map(renderStudy)}
        </details>
      ) : null}
      <div className={styles.spacer} />
      {/* Discreto de propósito: some do menu quando a tela Rumo receber os guardados. */}
      <a href={routeHref({ screen: "board" })} aria-current={route.screen === "board" ? "page" : undefined} className={styles.saved}>
        {text.screens.board}
        {saved ? (
          <>
            <span className={styles.count} aria-hidden="true">
              {saved}
            </span>
            <span className="sr-only">, {text.nav.boardPending(saved)}</span>
          </>
        ) : null}
      </a>
      <a
        href={routeHref({ screen: "settings" })}
        aria-current={route.screen === "settings" ? "page" : undefined}
        className={styles.item}
      >
        <Icon name="settings" />
        {text.screens.settings}
      </a>
      <PrivacyNotice />
      {connected ? null : (
        <p role="status" className={styles.offline}>
          {text.nav.reconnecting}
        </p>
      )}
    </CollapsibleNav>
  );
}
