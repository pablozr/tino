import { useEffect, useRef } from "react";
import { routeHref } from "../app/routes.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { Composer } from "./Composer.tsx";
import { SavedFocus } from "./SavedFocus.tsx";
import { ContextChips } from "./ContextChips.tsx";
import { MessageList } from "./MessageList.tsx";
import styles from "./TutorScreen.module.css";
import { useChat } from "./useChat.ts";
import { useConversation } from "./useConversation.ts";

const orderQuestion = "Por que essa ordem na sessão de hoje?";
const savedQuestion = "Quero decidir o que fazer com este guardado.";
const firstOpening = "Antes da primeira sessão, me conte o que você quer estudar e quanto tempo você tem por dia.";
const opening = "Pergunte o que estudar hoje, tire uma dúvida ou cole um link para guardar.";

export function TutorScreen({ ask, draft, saved }: { ask: string | undefined; draft: string | undefined; saved: string | undefined }) {
  const conversation = useConversation();
  const overview = useOverview().data;
  const { turn, send, retry, stop } = useChat();
  const context = saved ? { savedId: saved } : {};
  const entries = conversation.data?.entries;
  const asked = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const question = ask === "ordem" ? orderQuestion : ask === "guardado" && saved ? savedQuestion : null;
    if (!question || asked.current || !entries) return;
    asked.current = true;
    history.replaceState(null, "", saved ? `#/orientador?saved=${saved}` : "#/orientador");
    void send(question, context, entries.length);
  });

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [entries?.length, turn?.text, turn?.status]);

  if (!entries) {
    return (
      <>
        <TopBar title="Conversa" />
        {conversation.isError ? (
          <ErrorState
            className={styles.message}
            message="Não foi possível abrir a conversa."
            onRetry={() => void conversation.refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <p className={styles.message}>Abrindo a conversa…</p>
        )}
      </>
    );
  }

  return (
    <>
      <TopBar title="Conversa">
        <ContextChips />
      </TopBar>
      <div className={styles.body}>
        <div className={styles.scroll}>
          <div className={styles.thread}>
            {saved ? <SavedFocus id={saved} /> : null}
            <MessageList
              entries={entries}
              turn={turn}
              onRetry={() => retry(entries, context)}
              opening={entries.length === 0 && !turn && overview ? (overview.profileExists ? opening : firstOpening) : null}
            />
            <div ref={end} />
          </div>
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
