import { routeHref } from "../app/routes.ts";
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
import { StudyAside } from "./StudyAside.tsx";
import styles from "./StudyScreen.module.css";

const opening = "Esta é a conversa do estudo. Ainda não há mensagens aqui. Pergunte sobre as aulas ou peça a próxima.";

export function StudyScreen({ courseId, lesson }: { courseId: string; lesson: string | undefined }) {
  const overview = useOverview();
  const conversation = useConversation(courseId);
  const { turn, send, retry, stop, answer } = useChat(courseId);
  const { scrollRef, contentRef } = useFollowScroll(turn?.startedAt);
  const course = overview.data?.courses.find((c) => c.id === courseId);
  const entries = conversation.data?.entries;
  const context = { courseId, ...(lesson ? { lessonRef: { courseId, lessonId: lesson } } : {}) };

  if (overview.data && !course) {
    return (
      <div className={styles.card}>
        <TopBar title="Estudo" />
        <div className={styles.message}>
          <EmptyState href={routeHref({ screen: "today" })} action="Voltar ao Hoje">
            Estudo não encontrado. Este link não corresponde a um estudo no seu cofre.
          </EmptyState>
        </div>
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
    <div className={styles.frame}>
      <div className={styles.body}>
        <div className={styles.card}>
          <TopBar title={course.title}>
            <ContextChips lessonTitle={lesson ? course.lessons.find((l) => l.id === lesson)?.title : undefined} />
          </TopBar>
          <div className={styles.scroll} ref={scrollRef}>
            <div className={styles.thread} ref={contentRef}>
              <MessageList answer={answer} entries={entries} turn={turn} opening={entries.length === 0 && !turn ? opening : null} onRetry={() => retry(entries, context)} />
            </div>
          </div>
          <div className={styles.composer}>
            <Composer initialDraft="" draftKey={`estudo:${course.id}`} placeholder="Pergunte sobre as aulas ou peça a próxima" running={turn?.running ?? false} onSend={(message) => void send(message, context, entries.length)} onStop={stop} />
          </div>
        </div>
        <StudyAside course={course} />
      </div>
    </div>
  );
}
