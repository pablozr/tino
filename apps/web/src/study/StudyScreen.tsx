import { useState } from "react";
import { useGlass } from "../appearance/glass.ts";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { useOverview } from "../layout/useOverview.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { Composer } from "../tutor/Composer.tsx";
import { ContextChips } from "../tutor/ContextChips.tsx";
import { MessageList } from "../tutor/MessageList.tsx";
import { useChat } from "../tutor/useChat.ts";
import { useConversation } from "../tutor/useConversation.ts";
import { useFollowScroll } from "../tutor/useFollowScroll.ts";
import { EmptyState } from "../ui/EmptyState.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { studyMessages } from "./messages.ts";
import { StudyAside } from "./StudyAside.tsx";
import styles from "./StudyScreen.module.css";

export function StudyScreen({ courseId, lesson }: { courseId: string; lesson: string | undefined }) {
  const text = studyMessages[useLanguage()];
  const overview = useOverview();
  const conversation = useConversation(courseId);
  const { turn, send, retry, stop, answer } = useChat(courseId);
  const glass = useGlass("panel");
  const { scrollRef, contentRef } = useFollowScroll(turn?.startedAt);
  const course = overview.data?.courses.find((c) => c.id === courseId);
  const entries = conversation.data?.entries;
  const [picked, setPicked] = useState({ text: "", count: 0 });
  const context = { courseId, ...(lesson ? { lessonRef: { courseId, lessonId: lesson } } : {}) };
  const courseText = course ? [course.title, ...course.lessons.flatMap((item) => [item.title, item.summary]), ...course.planned.map((item) => item.title)] : [];
  const courseLang = course ? contentLang(course.title, ...courseText) : undefined;
  const lessonTitle = lesson ? course?.lessons.find((l) => l.id === lesson)?.title : undefined;
  const lessonLang = lessonTitle ? contentLang(lessonTitle, ...courseText) : undefined;

  if (overview.data && !course) {
    return (
      <div className={styles.card}>
        <TopBar title={text.title} />
        <div className={styles.message}>
          <EmptyState href={routeHref({ screen: "today" })} action={text.notFoundAction}>
            {text.notFoundText}
          </EmptyState>
        </div>
      </div>
    );
  }

  if (!entries || !course) {
    return (
      <div className={styles.card}>
        <TopBar title={course?.title ?? courseId} titleLang={courseLang} />
        {conversation.isError || overview.isError ? (
          <ErrorState
            className={styles.message}
            message={text.loadError}
            onRetry={() => {
              if (conversation.isError) void conversation.refetch();
              if (overview.isError) void overview.refetch();
            }}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>{text.loading}</p>
        )}
      </div>
    );
  }

  return (
    <div className={styles.frame}>
      <div className={styles.body}>
        <div ref={glass} className={styles.card}>
          <TopBar title={course.title} titleLang={courseLang}>
            <ContextChips lessonTitle={lessonTitle} lessonTitleLang={lessonLang} />
          </TopBar>
          <div className={`${styles.scroll} scroll-fade`} ref={scrollRef}>
            <div className={entries.length === 0 && !turn ? `${styles.thread} ${styles.empty}` : styles.thread} ref={contentRef}>
              <MessageList answer={answer} entries={entries} turn={turn} opening={entries.length === 0 && !turn ? text.opening : null} openingTitle={text.openingTitle} suggestions={course.total > 0 ? text.suggestions : []} onSuggest={(suggestion) => setPicked((last) => ({ text: suggestion, count: last.count + 1 }))} onRetry={() => retry(entries, context)} />
            </div>
          </div>
          <div className={styles.composer}>
            <Composer key={picked.count} initialDraft={picked.text} draftKey={`estudo:${course.id}`} placeholder={text.placeholder} running={turn?.running ?? false} onSend={(message) => void send(message, context, entries.length)} onStop={stop} />
          </div>
        </div>
        <StudyAside course={course} />
      </div>
    </div>
  );
}
