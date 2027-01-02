import type { DirectionsResponse, Language, OverviewResponse, TodayResponse } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { fullDate } from "../direction/format.ts";
import { useDirections } from "../direction/useDirections.ts";
import { useLanguage } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { useToday } from "../today/useToday.ts";
import { Composer } from "./Composer.tsx";
import { chatDraftKey, draftWith, keepDraft } from "./draftStore.ts";
import { SavedFocus } from "./SavedFocus.tsx";
import { ContextChips } from "./ContextChips.tsx";
import { readDraft } from "./draftStore.ts";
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

/** O que a pessoa já decidiu: a direção, o teste dela e o estudo em foco. `null` sem nada decidido. */
function knownText(directions: DirectionsResponse | undefined, today: TodayResponse | undefined, overview: OverviewResponse, language: Language): string | null {
  const t = tutorMessages[language].screen;
  const current = directions?.current;
  const direction = current?.directions.find(({ id }) => id === current.chosen?.directionId);
  // Até a releitura que segue o arquivar, `andamento.course` ainda traz o estudo arquivado.
  const inFocus = today?.andamento.course;
  const focus = overview.courses.some((course) => course.id === inFocus?.id && !course.archived) ? inFocus : null;
  // Só com um estudo, sem perfil nem direção, o orientador ainda precisa conhecer a pessoa.
  if (!direction && !(overview.profileExists && focus)) return null;
  const facts = [direction ? t.direction(direction.title) : null];
  if (current?.trialClosing) facts.push(t.trialEnded(fullDate(current.trialClosing.endedOn, language)));
  else if (direction && current?.trialEnd && !current.chosen?.closed) facts.push(t.trialUntil(fullDate(current.trialEnd, language)));
  if (focus) facts.push(t.focus(focus.title, focus.done, focus.total));
  return `${facts.filter(Boolean).join(" ")}\n\n${t.known}`;
}

export function TutorScreen({ ask, draft, saved }: { ask: string | undefined; draft: string | undefined; saved: string | undefined }) {
  const language = useLanguage();
  const t = tutorMessages[language].screen;
  const conversation = useConversation();
  const overview = useOverview();
  const directions = useDirections();
  const { today } = useToday();
  const { turn, send, retry, stop, answer } = useChat();
  const context = saved ? { savedId: saved } : {};
  const entries = conversation.data?.entries;
  const asked = useRef(false);
  const [picked, setPicked] = useState(() => ({ text: draft ? draftWith(chatDraftKey(), draft) : "", count: 0 }));
  const { scrollRef, contentRef } = useFollowScroll(turn?.startedAt);

  function askOnce(question: string) {
    if (asked.current || !entries) return;
    asked.current = true;
    history.replaceState(null, "", saved ? `#/orientador?saved=${saved}` : "#/orientador");
    void send(question, context, entries.length).then((refused) => {
      if (!refused) return;
      const typed = readDraft("conversa");
      setPicked((last) => ({ text: typed ? `${question}\n\n${typed}` : question, count: last.count + 1 }));
    });
  }

  // O texto do endereço entra no rascunho da caixa: no endereço, ele voltaria a cada recarga, mesmo já enviado.
  useEffect(() => {
    if (!draft) return;
    const text = draftWith(chatDraftKey(), draft);
    keepDraft(chatDraftKey(), text);
    setPicked((last) => (last.text === text ? last : { text, count: last.count + 1 }));
    history.replaceState(null, "", routeHref({ screen: "tutor", ...(saved ? { saved } : {}) }));
  }, [draft, saved]);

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
  // A abertura espera o que ela cita, para não tratar por um instante quem já decidiu como quem chega agora.
  const opening = overview.isPending || directions.isPending || today.isPending;
  const known = overview.data && !opening ? knownText(directions.data, today.data, overview.data, language) : null;
  const firstTime = overview.data?.profileExists === false && overview.data.tutor.lastApiKeySource !== "oauth";
  const greeting = known
    ? `${known}${firstTime ? `\n\n${t.loginFirst}` : ""}`
    : overview.data ? openingText(overview.data.profileExists, overview.data.tutor.lastApiKeySource, language) : t.greeting;
  return (
    <>
      {header}
      <div className={styles.body}>
        <div className={`${styles.scroll} scroll-fade`} ref={scrollRef}>
          <div className={empty ? `${styles.thread} ${styles.empty}` : styles.thread} ref={empty ? null : contentRef}>
            {saved ? (
              <SavedFocus id={saved} onReady={ask === "guardado" ? () => askOnce(t.savedQuestion) : undefined} fallback={
                <EmptyState compact href={routeHref({ screen: "direction" })} action={t.seeBoard}>
                  {t.savedMissing}
                </EmptyState>
              } />
            ) : null}
            {empty && opening ? loading : null}
            <MessageList answer={answer}
              entries={entries}
              turn={turn}
              onRetry={() => retry(entries, context)}
              suggestions={(known || overview.data?.profileExists) && !draft ? t.suggestions : []}
              onSuggest={(text) => setPicked((last) => ({ text, count: last.count + 1 }))}
              opening={empty && !opening ? greeting : null}
              {...(known ? { openingTitle: t.knownTitle } : {})}
            />
          </div>
        </div>
        <div className={styles.composer}>
          <Composer
            key={picked.count}
            initialDraft={picked.text}
            draftKey={chatDraftKey()}
            running={turn?.running ?? false}
            onSend={(message) => send(message, context, entries.length)}
            onStop={stop}
          />
        </div>
      </div>
    </>
  );
}
