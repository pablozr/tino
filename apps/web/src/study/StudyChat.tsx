import type { OverviewCourse } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Composer } from "../tutor/Composer.tsx";
import { ContextChips } from "../tutor/ContextChips.tsx";
import { MessageList } from "../tutor/MessageList.tsx";
import { tutorMessages } from "../tutor/messages.ts";
import type { useChat } from "../tutor/useChat.ts";
import { useConversation } from "../tutor/useConversation.ts";
import { useFollowScroll } from "../tutor/useFollowScroll.ts";
import { ErrorState } from "../ui/ErrorState.tsx";
import { studyMessages } from "./messages.ts";
import styles from "./StudyChat.module.css";

type StudyChatProps = {
  course: OverviewCourse;
  courseText: string[];
  lesson: string | undefined;
  chat: ReturnType<typeof useChat>;
  draftKey: string;
  /** Texto posto na caixa por um botão da tela; `count` muda a cada vez. */
  picked: { text: string; count: number };
  onPick: (message: string) => void;
};

/** A conversa do curso. Carrega e falha sozinha: o caminho das aulas ao lado continua de pé. */
export function StudyChat({ course, courseText, lesson, chat, draftKey, picked, onPick }: StudyChatProps) {
  const language = useLanguage();
  const text = studyMessages[language];
  const screen = tutorMessages[language].screen;
  const conversation = useConversation(course.id);
  const { turn, send, retry, stop, answer } = chat;
  const { scrollRef, contentRef } = useFollowScroll(turn?.startedAt);
  const entries = conversation.data?.entries;
  const context = { courseId: course.id, ...(lesson ? { lessonRef: { courseId: course.id, lessonId: lesson } } : {}) };
  const lessonTitle = lesson ? course.lessons.find((item) => item.id === lesson)?.title : undefined;
  const suggestions = course.total === 0 ? [] : course.planned.length > 0 ? [text.nextSuggestion, ...text.suggestions] : text.suggestions;
  const empty = entries?.length === 0 && !turn;

  return (
    <>
      <div className={styles.head}>
        <ContextChips lessonTitle={lessonTitle} lessonTitleLang={lessonTitle ? contentLang(lessonTitle, ...courseText) : undefined} />
      </div>
      {entries ? (
        <>
          <div className={`${styles.scroll} scroll-fade`} ref={scrollRef}>
            <div className={empty ? `${styles.thread} ${styles.empty}` : styles.thread} ref={contentRef}>
              <MessageList answer={answer} entries={entries} turn={turn} opening={empty ? text.opening : null} openingTitle={text.openingTitle} suggestions={suggestions} onSuggest={onPick} onRetry={() => retry(entries, context)} />
            </div>
          </div>
          <div className={styles.composer}>
            {/* Ao abrir o Estudo o foco fica no título; só vai para a caixa quando a pessoa veio conversar. */}
            <Composer key={picked.count} autoFocus={lesson !== undefined || picked.count > 0} initialDraft={picked.text} draftKey={draftKey} placeholder={text.placeholder} running={turn?.running ?? false} onSend={(message) => send(message, context, entries.length)} onStop={stop} />
          </div>
        </>
      ) : conversation.isError ? (
        <ErrorState className={styles.message} message={screen.openError} onRetry={() => void conversation.refetch()} todayHref={routeHref({ screen: "today" })} />
      ) : (
        <p role="status" className={styles.message}>{screen.opening}</p>
      )}
    </>
  );
}
