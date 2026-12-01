import type { LessonRef } from "@tino/core";
import { useEffect, useRef } from "react";
import { TopBar } from "../layout/TopBar.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { useLesson } from "../lesson/useLesson.ts";
import { Composer } from "./Composer.tsx";
import { SavedFocus } from "./SavedFocus.tsx";
import { ContextChips } from "./ContextChips.tsx";
import { MessageList } from "./MessageList.tsx";
import styles from "./TutorScreen.module.css";
import { useChat } from "./useChat.ts";
import { useConversation } from "./useConversation.ts";

const orderQuestion = "Por que essa ordem na sessão de hoje?";
const savedQuestion = "Quero decidir o que fazer com este guardado.";
const opening = "Antes da primeira sessão, me conte o que você quer estudar e quanto tempo você tem por dia.";

export function TutorScreen({ ask, lesson, draft, saved }: { ask: string | undefined; lesson: string | undefined; draft: string | undefined; saved: string | undefined }) {
  const conversation = useConversation();
  const overview = useOverview().data;
  const { turn, send, stop } = useChat();
  const [courseId, lessonId] = lesson?.split("/") ?? [];
  const lessonRef: LessonRef | undefined = courseId && lessonId ? { courseId, lessonId } : undefined;
  const context = { ...(lessonRef ? { lessonRef } : {}), ...(saved ? { savedId: saved } : {}) };
  const lessonQuery = useLesson(courseId ?? "", lessonId ?? "");
  const entries = conversation.data?.entries;
  const asked = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const question = ask === "ordem" ? orderQuestion : ask === "guardado" && saved ? savedQuestion : null;
    if (!question || asked.current || !entries) return;
    asked.current = true;
    const params = new URLSearchParams();
    if (lesson) params.set("lesson", lesson);
    if (saved) params.set("saved", saved);
    history.replaceState(null, "", params.size ? `#/orientador?${params}` : "#/orientador");
    void send(question, context, entries.length);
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
          {saved ? <SavedFocus id={saved} /> : null}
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
            onSend={(message) => void send(message, context, entries.length)}
            onStop={stop}
          />
        </div>
      </div>
    </>
  );
}
