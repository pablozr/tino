import type { LessonRef } from "@tino/core";
import { useEffect, useRef } from "react";
import { TopBar } from "../layout/TopBar.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { useLesson } from "../lesson/useLesson.ts";
import { Composer } from "./Composer.tsx";
import { ContextChips } from "./ContextChips.tsx";
import { MessageList } from "./MessageList.tsx";
import styles from "./TutorScreen.module.css";
import { useChat } from "./useChat.ts";
import { useConversation } from "./useConversation.ts";

const orderQuestion = "Por que essa ordem na sessão de hoje?";
const opening = "Antes da primeira sessão, me conte o que você quer estudar e quanto tempo você tem por dia.";

export function TutorScreen({ ask, lesson, draft }: { ask: string | undefined; lesson: string | undefined; draft: string | undefined }) {
  const conversation = useConversation();
  const overview = useOverview().data;
  const { turn, send, stop } = useChat();
  const [courseId, lessonId] = lesson?.split("/") ?? [];
  const lessonRef: LessonRef | undefined = courseId && lessonId ? { courseId, lessonId } : undefined;
  const lessonQuery = useLesson(courseId ?? "", lessonId ?? "");
  const entries = conversation.data?.entries;
  const asked = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ask !== "ordem" || asked.current || !entries) return;
    asked.current = true;
    history.replaceState(null, "", lesson ? `#/orientador?lesson=${lesson}` : "#/orientador");
    void send(orderQuestion, lessonRef, entries.length);
  });

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [entries?.length, turn?.text, turn?.status]);

  if (!entries) {
    return (
      <>
        <TopBar title="Orientador" />
        <p className={styles.message}>{conversation.isError ? "Não foi possível abrir a conversa." : "Abrindo a conversa…"}</p>
      </>
    );
  }

  return (
    <>
      <TopBar title="Orientador">
        <ContextChips lessonTitle={lessonRef ? lessonQuery.data?.lesson.title : undefined} />
      </TopBar>
      <div className={styles.body}>
        <div className={styles.thread}>
          <MessageList
            entries={entries}
            turn={turn}
            opening={entries.length === 0 && !turn && overview?.profileExists === false ? opening : null}
          />
          <div ref={end} />
        </div>
        <div className={styles.composer}>
          <Composer
            initialDraft={draft ?? ""}
            running={turn?.running ?? false}
            onSend={(message) => void send(message, lessonRef, entries.length)}
            onStop={stop}
          />
        </div>
      </div>
    </>
  );
}
