import { useEffect, useRef } from "react";
import { routeHref } from "../app/routes.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { Composer } from "./Composer.tsx";
import { SavedFocus } from "./SavedFocus.tsx";
import { ContextChips } from "./ContextChips.tsx";
import { MessageList } from "./MessageList.tsx";
import styles from "./TutorScreen.module.css";
import { useChat } from "./useChat.ts";
import { useConversation } from "./useConversation.ts";
import { loginFirst } from "./turn-announcement.ts";
import { useFollowScroll } from "./useFollowScroll.ts";

const orderQuestion = "Por que essa ordem na sessão de hoje?";
const savedQuestion = "Quero decidir o que fazer com este guardado.";
const firstOpening = "Antes da primeira sessão, me conte o que você quer estudar e quanto tempo você tem por dia.";
const opening = "Você ainda não enviou mensagens nesta conversa. Pergunte o que estudar hoje, tire uma dúvida ou cole um link para guardar.";

/** Na primeira conversa, a abertura também diz que é preciso entrar no Claude Code; com o login já visto, não repete. */
export function openingText(profileExists: boolean, credentialSource: string | null): string {
  if (profileExists) return opening;
  return credentialSource === "oauth" ? firstOpening : `${firstOpening}\n\n${loginFirst}`;
}

export function TutorScreen({ ask, draft, saved }: { ask: string | undefined; draft: string | undefined; saved: string | undefined }) {
  const conversation = useConversation();
  const overview = useOverview();
  const { turn, send, retry, stop, answer } = useChat();
  const context = saved ? { savedId: saved } : {};
  const entries = conversation.data?.entries;
  const asked = useRef(false);
  const { scrollRef, contentRef } = useFollowScroll(turn?.startedAt);

  function askOnce(question: string) {
    if (asked.current || !entries) return;
    asked.current = true;
    history.replaceState(null, "", saved ? `#/orientador?saved=${saved}` : "#/orientador");
    void send(question, context, entries.length);
  }

  useEffect(() => {
    if (ask === "ordem") askOnce(orderQuestion);
  });

  const header = <TopBar title="Conversa"><ContextChips /></TopBar>;
  const loading = <p role="status" className={styles.loading}>Abrindo a conversa…</p>;
  if (!entries) {
    return (
      <>
        {header}
        {conversation.isError ? (
          <ErrorState
            className={styles.message}
            message="Não foi possível abrir a conversa."
            onRetry={() => void conversation.refetch()}
            todayHref={routeHref({ screen: "today" })}
          />
        ) : (
          <div className={styles.thread}>{loading}</div>
        )}
      </>
    );
  }

  const empty = entries.length === 0 && !turn;
  const greeting = overview.data ? openingText(overview.data.profileExists, overview.data.tutor.lastApiKeySource) : opening;
  return (
    <>
      {header}
      <div className={styles.body}>
        <div className={styles.scroll} ref={scrollRef}>
          <div className={styles.thread} ref={empty ? null : contentRef}>
            {saved ? (
              <SavedFocus id={saved} onReady={ask === "guardado" ? () => askOnce(savedQuestion) : undefined} fallback={
                <EmptyState compact href={routeHref({ screen: "board" })} action="Ver quadro">
                  Este assunto não está mais entre os guardados. Escolha outro no quadro.
                </EmptyState>
              } />
            ) : null}
            {empty && overview.isPending ? loading : null}
            <MessageList answer={answer}
              entries={entries}
              turn={turn}
              onRetry={() => retry(entries, context)}
              opening={empty && !overview.isPending ? greeting : null}
            />
          </div>
        </div>
        <div className={styles.composer}>
          <Composer
            initialDraft={draft ?? ""}
            draftKey="conversa"
            running={turn?.running ?? false}
            onSend={(message) => void send(message, context, entries.length)}
            onStop={stop}
          />
        </div>
      </div>
    </>
  );
}
