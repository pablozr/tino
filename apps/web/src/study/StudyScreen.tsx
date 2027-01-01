import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../api/client.ts";
import { routeHref } from "../app/routes.ts";
import { Cover } from "../covers/Cover.tsx";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { ScreenHeading } from "../layout/ScreenHeading.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { useFocusCourse } from "../today/useFocusCourse.ts";
import { useToday } from "../today/useToday.ts";
import { chatDraftKey, readDraft } from "../tutor/draftStore.ts";
import { useChat } from "../tutor/useChat.ts";
import { EmptyState } from "../ui/EmptyState.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { studyMessages } from "./messages.ts";
import { StudyChat } from "./StudyChat.tsx";
import { StudyPath } from "./StudyPath.tsx";
import styles from "./StudyScreen.module.css";
import { useChatOpen } from "./useChatOpen.ts";

/** O caminho das aulas no centro e a conversa do curso ao lado; em janela estreita, um de cada vez (o CSS decide). */
export function StudyScreen({ courseId, lesson }: { courseId: string; lesson: string | undefined }) {
  const text = studyMessages[useLanguage()];
  const overview = useOverview();
  const chat = useChat(courseId);
  const [open, setOpen] = useChatOpen(lesson !== undefined);
  const [view, setView] = useState<"path" | "chat">(lesson ? "chat" : "path");
  const [picked, setPicked] = useState({ text: "", count: 0 });
  const focusId = useToday().today.data?.andamento.course?.id;
  const focus = useFocusCourse();
  const focusLabel = useRef<HTMLSpanElement>(null);
  const pathId = useId();
  const chatId = useId();
  const course = overview.data?.courses.find((item) => item.id === courseId);
  const courseText = course ? [course.title, ...course.lessons.flatMap((item) => [item.title, item.summary]), ...course.planned.map((item) => item.title)] : [];
  const draftKey = chatDraftKey(courseId);
  const running = chat.turn?.running ?? false;
  const inFocus = course !== undefined && !course.archived && course.id === focusId;
  // Terminado ou arquivado não dá próximo passo: pôr em foco só levaria a escolher outro.
  const canFocus = course !== undefined && !course.archived && !inFocus && focusId !== courseId && (course.total === 0 || course.done < course.total);

  // O botão dá lugar a "Em foco": quem usa o teclado continua no mesmo ponto.
  useEffect(() => {
    if (focus.isSuccess && inFocus && document.activeElement === document.body) focusLabel.current?.focus();
  }, [focus.isSuccess, inFocus]);

  /** Põe um texto na caixa da conversa, com o foco, sem enviar. Vazio, só leva à caixa. */
  function write(message: string) {
    setOpen(true);
    setView("chat");
    setPicked((last) => ({ text: message, count: last.count + 1 }));
  }

  function request(message: string) {
    const draft = readDraft(draftKey);
    write(!draft || draft.includes(message) ? draft || message : `${draft}\n\n${message}`);
  }

  return (
    <div className={styles.frame} data-chat={open ? "open" : "closed"} data-view={view}>
      <header className={styles.header}>
        {course ? <Cover mini id={course.id} title={course.title} className={styles.cover} /> : null}
        <ScreenHeading title={course?.title ?? text.title} className={styles.title} lang={course ? contentLang(course.title, ...courseText) : undefined} />
        {course ? (
          <>
            {course.total > 0 ? <span className={styles.progress}>{text.progress(course.done, course.total)}</span> : null}
            {inFocus ? (
              <span ref={focusLabel} tabIndex={-1} className={styles.inFocus}>
                {text.inFocus}
              </span>
            ) : canFocus ? (
              <button
                type="button"
                className={styles.setFocus}
                aria-disabled={focus.isPending || undefined}
                onClick={() => {
                  if (!focus.isPending) focus.mutate(course.id);
                }}
              >
                {text.setFocus}
              </button>
            ) : null}
            <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={chatId} onClick={() => setOpen(!open)}>
              {running && !open ? text.chatRunning : text.chat}
            </button>
            <div role="group" aria-label={text.show} className={styles.views}>
              <button type="button" aria-pressed={view === "path"} aria-controls={pathId} onClick={() => setView("path")}>
                {text.lessons}
              </button>
              <button type="button" aria-pressed={view === "chat"} aria-controls={chatId} onClick={() => setView("chat")}>
                {running && view === "path" ? text.chatRunning : text.chat}
              </button>
            </div>
          </>
        ) : null}
      </header>
      {course && focus.isError ? (
        <p role="alert" className={styles.focusError}>
          {focus.error instanceof ApiError && focus.error.code ? focus.error.message : text.focusError}
        </p>
      ) : null}
      {course ? (
        <div className={styles.body}>
          <div id={pathId} className={`${styles.path} scroll-fade`}>
            <StudyPath course={course} courseText={courseText} onRequest={request} onWrite={() => write("")} />
          </div>
          <section id={chatId} aria-label={text.chatLabel} className={styles.chat}>
            <StudyChat course={course} courseText={courseText} lesson={lesson} chat={chat} draftKey={draftKey} picked={picked} onPick={write} />
          </section>
        </div>
      ) : overview.data ? (
        <div className={styles.message}>
          <EmptyState href={routeHref({ screen: "today" })} action={text.notFoundAction}>
            {text.notFoundText}
          </EmptyState>
        </div>
      ) : overview.isError ? (
        <ErrorState className={styles.message} message={text.loadError} onRetry={() => void overview.refetch()} todayHref={routeHref({ screen: "today" })} />
      ) : (
        <p role="status" className={styles.message}>{text.loading}</p>
      )}
    </div>
  );
}
