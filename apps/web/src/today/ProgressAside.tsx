import type { TodayAndamento } from "@tino/core";
import { useGlass } from "../appearance/glass.ts";
import { EmptyState } from "../ui/EmptyState.tsx";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { sessionCount } from "./format.ts";
import { todayMessages } from "./messages.ts";
import styles from "./ProgressAside.module.css";

export function ProgressAside({ andamento, floating = false }: { andamento: TodayAndamento | undefined; floating?: boolean }) {
  const language = useLanguage();
  const glass = useGlass(floating ? "tile" : null);
  const text = todayMessages[language];
  if (!andamento) return <div aria-hidden="true" className={floating ? `${styles.aside} ${styles.floating}` : styles.aside} />;
  const { plan, course, last14, sessions14, streakNote, trail } = andamento;
  const active = last14.filter(Boolean).length;
  return (
    <aside aria-label={text.progressLabel} className={floating ? `${styles.aside} ${styles.floating}` : styles.aside}>
      <dl ref={glass} className={styles.facts}>
        {plan ? (
          <>
            <dt>{text.plan}</dt>
            <dd>
              {text.week(plan.week, plan.total)}
            </dd>
          </>
        ) : null}
        {course ? (
          <>
            <dt>{text.course}</dt>
            <dd lang={contentLang(course.title, trail?.courseTitle, trail?.label)}>{course.title}</dd>
            <dt>{text.lessons}</dt>
            <dd className={styles.number}>
              {text.lessonsProgress(course.done, course.total)}
            </dd>
          </>
        ) : null}
      </dl>
      {trail ? (
        <a href={routeHref({ screen: "trail", courseId: trail.courseId })} ref={glass} className={styles.trail}>
          <Icon name="play" className={styles.trailIcon} />
          <span>
            {text.nextTrailPrefix}{" "}
            <span lang={contentLang(trail.label, trail.courseTitle)}>{trail.label}</span>
            {" · "}
            <span lang={contentLang(trail.courseTitle, trail.label)}>{trail.courseTitle}</span>
          </span>
        </a>
      ) : null}
      <div ref={glass} className={styles.history}>
        <div className={styles.historyHeader}>
          <span className={styles.label}>{text.last14Days}</span>
          <span className={styles.number}>{sessionCount(sessions14, language)}</span>
        </div>
        <div
          role="img"
          aria-label={text.historyLabel(active, last14.length - active)}
          className={styles.grid}
        >
          {last14.map((hadSession, index) => (
            <span key={index} className={hadSession ? styles.cellOn : styles.cell} />
          ))}
        </div>
        {sessions14 === 0 ? (
          <EmptyState compact href={routeHref({ screen: "tutor" })} action={text.planSession}>
            {text.noSessions}
          </EmptyState>
        ) : null}
        {streakNote ? <span className={styles.note}>{streakNote}</span> : null}
      </div>
    </aside>
  );
}
