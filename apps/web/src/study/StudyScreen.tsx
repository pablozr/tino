import { useEffect, useRef } from "react";
import { routeHref } from "../app/routes.ts";
import { useOverview } from "../layout/useOverview.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { Composer } from "../tutor/Composer.tsx";
import { ContextChips } from "../tutor/ContextChips.tsx";
import { MessageList } from "../tutor/MessageList.tsx";
import { useChat } from "../tutor/useChat.ts";
import { useConversation } from "../tutor/useConversation.ts";
import { ErrorState } from "../ui/ErrorState.tsx";
import { StudyAside } from "./StudyAside.tsx";
import styles from "./StudyScreen.module.css";

const opening = "Este é o chat do estudo. Pergunte sobre as aulas ou peça a próxima.";

export function StudyScreen({ courseId, lesson }: { courseId: string; lesson: string | undefined }) {
  const overview = useOverview();
  const conversation = useConversation(courseId);
  const { turn, send, retry, stop } = useChat(courseId);
  const end = useRef<HTMLDivElement>(null);
  const course = overview.data?.courses.find((c) => c.id === courseId);
  const entries = conversation.data?.entries;
  const context = { courseId, ...(lesson ? { lessonRef: { courseId, lessonId: lesson } } : {}) };

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [entries?.length, turn?.text, turn?.status]);

  if (overview.data && !course) {
    return (
      <div className={styles.card}>
        <TopBar title={courseId} />
        <p className={styles.message}>Estudo não encontrado.</p>
      </div>
    );
  }

  if (!entries || !course) {
    return (
      <div className={styles.card}>
        <TopBar title={course?.title ?? courseId} />
        {conversation.isError || overview.isError ? (
          <ErrorState
            className={styles.message}
            message="Não foi possível abrir o estudo."
            onRetry={() => {
              if (conversation.isError) void conversation.refetch();
              if (overview.isError) void overview.refetch();
            }}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>Abrindo o estudo…</p>
        )}
      </div>
    );
  }

  return (
    <div className={styles.body}>
      <div className={styles.card}>
        <TopBar title={course.title} />
        <div className={styles.scroll}>
          <div className={styles.thread}>
            <MessageList entries={entries} turn={turn} opening={entries.length === 0 && !turn ? opening : null} onRetry={() => retry(entries, context)} />
            <div ref={end} />
          </div>
        </div>
        <div className={styles.composer}>
          <Composer initialDraft="" placeholder="Pergunte sobre as aulas ou peça a próxima" running={turn?.running ?? false} onSend={(message) => void send(message, context, entries.length)} onStop={stop}>
            <ContextChips lessonTitle={lesson ? course.lessons.find((l) => l.id === lesson)?.title : undefined} />
          </Composer>
        </div>
      </div>
      <StudyAside course={course} />
    </div>
  );
}
