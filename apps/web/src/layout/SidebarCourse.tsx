import { type RefObject, useEffect, useId, useRef, useState } from "react";
import type { OverviewCourse } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { Cover } from "../covers/Cover.tsx";
import { contentLang } from "../language/content-language.ts";
import { useLanguage, useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./Sidebar.module.css";
import { relativeTime, spokenRelativeTime } from "./studies.ts";

const RING_RADIUS = 5.5;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function Ring({ done, total }: { done: number; total: number }) {
  const complete = total > 0 && done === total;
  const fraction = total > 0 ? done / total : 0;
  const arc = RING_LENGTH * fraction;
  const remaining = RING_LENGTH - arc;
  const dots = fraction === 0 ? 8 : Math.max(0, Math.floor(remaining / 3.8) - 1);
  // Sem arco, a volta fecha no primeiro ponto. Com arco, reservamos espaço nas duas pontas.
  const step = (1 - fraction) / (fraction === 0 ? dots : dots + 1);
  return (
    <svg className={styles.ring} viewBox="0 0 14 14" aria-hidden="true">
      <circle className={styles.track} cx="7" cy="7" r={RING_RADIUS} stroke="var(--border-strong)" />
      <circle
        cx="7"
        cy="7"
        r={RING_RADIUS}
        stroke={complete ? "var(--ok)" : "var(--accent-text)"}
        className={complete ? styles.complete : undefined}
        strokeDasharray={`${arc} ${RING_LENGTH}`}
        strokeLinecap="round"
        transform="rotate(-90 7 7)"
      />
      <g className={styles.dots} fill="currentColor">
        {Array.from({ length: dots }, (_, i) => {
          const angle = 360 * (fraction + step * (i + 1));
          return <circle key={angle} cx="7" cy="1.5" r="1" transform={`rotate(${angle} 7 7)`} />;
        })}
      </g>
    </svg>
  );
}

/**
 * Menu de opções do estudo. `onClose` fecha sem mexer no foco (clique fora). O Esc da linha devolve o foco ao botão
 * que abriu. Quando o Tab leva o foco para fora do menu e do botão, o menu também fecha com `onClose` (card 262, WCAG 2.4.3).
 * É um painel de botões comuns na ordem do Tab, sem `role="menu"` (card 265): um menu ARIA promete foco no primeiro
 * item e setas, e aqui o teclado anda só com Tab (WCAG 4.1.2).
 */
export function ArchiveMenu({
  archived,
  onChoose,
  onClose,
  trigger,
  id,
}: {
  archived: boolean;
  onChoose: () => void;
  onClose: () => void;
  trigger?: RefObject<HTMLButtonElement | null>;
  id?: string;
}) {
  const text = useMessages(layoutMessages).course;
  const ref = useRef<HTMLUListElement>(null);
  // Só o Tab dispara: sem `relatedTarget` (janela perdeu o foco, clique em área sem foco) o clique fora já cuida.
  useEffect(() => {
    function onFocusOut(event: FocusEvent) {
      const next = event.relatedTarget;
      if (!(next instanceof Node)) return;
      if (ref.current?.contains(next) || trigger?.current?.contains(next)) return;
      onClose();
    }
    document.addEventListener("focusout", onFocusOut);
    return () => document.removeEventListener("focusout", onFocusOut);
  }, [onClose, trigger]);
  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) onClose();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [onClose]);
  return (
    <ul ref={ref} id={id} className={styles.menu}>
      <li>
        <button type="button" onClick={onChoose}>
          <Icon name="archive" />
          {archived ? text.unarchive : text.archive}
        </button>
      </li>
    </ul>
  );
}

/** `lessonId`: a aula aberta no momento, quando há uma; sem ela vale a próxima pendente. */
export function SidebarCourse({
  course,
  current,
  lessonId,
  now,
  onArchive,
}: {
  course: OverviewCourse;
  current: boolean;
  lessonId?: string;
  now: Date;
  onArchive: (archived: boolean) => void;
}) {
  const language = useLanguage();
  const text = useMessages(layoutMessages).course;
  const [menuOpen, setMenuOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const titleId = useId();
  const metaId = useId();
  const optionsId = useId();
  const optionsTitleId = useId();
  // Texto maior do mesmo curso, para desempatar um título curto ("Consenso"); o título com idioma próprio não muda.
  const courseText = [course.title, ...course.lessons.flatMap((item) => [item.title, item.summary]), ...course.planned.map((item) => item.title)];
  const titleLang = contentLang(course.title, ...courseText);
  const closeMenu = () => setMenuOpen(false);
  const escapeMenu = () => {
    setMenuOpen(false);
    moreRef.current?.focus();
  };

  const nowLesson = course.lessons.find((lesson) => lesson.id === (lessonId ?? course.next?.id));
  const afterIndex = nowLesson ? course.lessons.indexOf(nowLesson) + 1 : 0;
  const nextLesson = course.lessons.slice(afterIndex).find((lesson) => !course.completed.includes(lesson.id));
  const subLessons = [
    ...(nowLesson ? [{ lesson: nowLesson, on: true }] : []),
    ...(nextLesson ? [{ lesson: nextLesson, on: false }] : []),
  ];

  return (
    <>
      <div
        className={styles.study}
        onKeyDown={(event) => {
          if (!menuOpen) return;
          // As setas também movem a lista da tela atrás do menu; com ele aberto, não saem daqui.
          if (event.key === "ArrowDown" || event.key === "ArrowUp") event.stopPropagation();
          if (event.key !== "Escape") return;
          event.stopPropagation();
          escapeMenu();
        }}
      >
        <a
          href={routeHref({ screen: "study", courseId: course.id })}
          aria-current={current ? "page" : undefined}
          aria-labelledby={`${titleId} ${metaId}`}
          className={styles.studyLink}
        >
          <Cover id={course.id} title={course.title} mini className={styles.cover} />
          {/* O nome lido pelo Narrador: "Sistemas distribuídos, 3 de 5 aulas, há 3 dias". O título leva o idioma do
              próprio texto; o progresso e o tempo ficam com o idioma da interface. */}
          <span className={styles.studyText}>
            <span id={titleId} className={styles.courseTitle} lang={titleLang}>
              {course.title}<span className="sr-only">,</span>
            </span>{" "}
            <span id={metaId} className={styles.progress}>
              <Ring done={course.done} total={course.total} />
              <span>
                {text.lessonsDone(course.done, course.total)}
                {course.lastActivityAt ? <span className="sr-only">, {spokenRelativeTime(course.lastActivityAt, now, language)}</span> : null}
              </span>
            </span>
          </span>
        </a>
        {/* Fora do link (card 258): o nome do link diz o tempo por extenso, e a forma curta ("há 3 d") dentro dele
            deixaria o texto visível fora do nome (WCAG 2.5.3). Aqui ela é só visual; o leitor de tela já ouviu "há 3 dias". */}
        {course.lastActivityAt ? (
          <span className={styles.when} aria-hidden="true">
            {relativeTime(course.lastActivityAt, now, language)}
          </span>
        ) : null}
        <button
          ref={moreRef}
          type="button"
          className={styles.more}
          aria-labelledby={`${optionsId} ${optionsTitleId}`}
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {/* "Opções de" na interface e o título do curso no idioma dele (card 364). */}
          <span id={optionsId} className="sr-only">{text.optionsPrefix}</span>{" "}
          <span id={optionsTitleId} className="sr-only" lang={titleLang}>{course.title}</span>
          <Icon name="more" />
        </button>
        {menuOpen ? (
          <ArchiveMenu
            archived={course.archived}
            onClose={closeMenu}
            trigger={moreRef}
            id={menuId}
            onChoose={() => {
              closeMenu();
              onArchive(!course.archived);
            }}
          />
        ) : null}
      </div>
      {current && subLessons.length > 0 ? (
        <div className={styles.sub}>
          {subLessons.map(({ lesson, on }) => (
            <a key={lesson.id} href={routeHref({ screen: "study", courseId: course.id, lesson: lesson.id })} lang={contentLang(lesson.title, ...courseText)}>
              <span className={on ? `${styles.dot} ${styles.dotOn}` : styles.dot} />
              <span className={styles.subTitle}>{lesson.title}</span>
            </a>
          ))}
        </div>
      ) : null}
    </>
  );
}
