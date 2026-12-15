import type { Language } from "@tino/core";
import { useEffect, useRef } from "react";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { Composer } from "./Composer.tsx";
import { SavedFocus } from "./SavedFocus.tsx";
import { ContextChips } from "./ContextChips.tsx";
import { MessageList } from "./MessageList.tsx";
import { tutorMessages } from "./messages.ts";
import styles from "./TutorScreen.module.css";
import { useChat } from "./useChat.ts";
import { useConversation } from "./useConversation.ts";
import { useFollowScroll } from "./useFollowScroll.ts";

/** Na primeira conversa, a abertura também diz que é preciso entrar no Claude Code; com o login já visto, não repete. */
export function openingText(profileExists: boolean, credentialSource: string | null, language: Language): string {
  const t = tutorMessages[language].screen;
  if (profileExists) return t.greeting;
  return credentialSource === "oauth" ? t.firstGreeting : `${t.firstGreeting}\n\n${t.loginFirst}`;
}

export function TutorScreen({ ask, draft, saved }: { ask: string | undefined; draft: string | undefined; saved: string | undefined }) {
  const language = useLanguage();
  const t = tutorMessages[language].screen;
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
    if (ask === "ordem") askOnce(t.orderQuestion);
  });

  const header = <TopBar title={t.title}><ContextChips /></TopBar>;
  const loading = <p role="status" className={styles.loading}>{t.opening}</p>;
  if (!entries) {
    return (
      <>
        {header}
        {conversation.isError ? (
          <ErrorState
            className={styles.message}
            message={t.openError}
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
  const greeting = overview.data ? openingText(overview.data.profileExists, overview.data.tutor.lastApiKeySource, language) : t.greeting;
  return (
    <>
      {header}
      <div className={styles.body}>
        <div className={styles.scroll} ref={scrollRef}>
          <div className={styles.thread} ref={empty ? null : contentRef}>
            {saved ? (
              <SavedFocus id={saved} onReady={ask === "guardado" ? () => askOnce(t.savedQuestion) : undefined} fallback={
                <EmptyState compact href={routeHref({ screen: "board" })} action={t.seeBoard}>
                  {t.savedMissing}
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
