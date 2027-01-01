import { interruptedReply } from "@tino/core/conversation/conversation.schema.ts";
import type { ConversationEntry, Language } from "@tino/core";
import { memo, useMemo, useState, type ReactNode } from "react";
import { contentLang, detectContentLanguage, stickyContentLanguage } from "../language/content-language.ts";
import { useLanguage, useMessages } from "../language/language.ts";
import { BrandMark } from "../ui/BrandMark.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { ActionRows } from "./ActionRows.tsx";
import { answerText, type makeAnswer } from "./answered-by.ts";
import { Activity } from "./activity/Activity.tsx";
import { turnBusy, turnText, type startTurn } from "./chat-stream.ts";
import { tutorMessages } from "./messages.ts";
import styles from "./MessageList.module.css";
import { formatMessageTime } from "./message-time.ts";
import { chatComponents } from "./rich/chat-components.tsx";
import { Opening } from "./Opening.tsx";
import { LoginSteps } from "./LoginSteps.tsx";
import { nextAnnouncement, replyErrorMessage } from "./turn-announcement.ts";
import { useCopy } from "./useCopy.ts";

/**
 * A única região viva do chat: uma frase por mudança de estado do turno. A lista não é viva; se fosse, o leitor de
 * tela releria a resposta a cada pedaço, os cartões remontados, o relógio e a troca final pelas mensagens gravadas.
 */
function TurnAnnouncer({ turn }: { turn: ReturnType<typeof startTurn> | null }) {
  const [message, setMessage] = useState("");
  const language = useLanguage();
  const next = nextAnnouncement(message, turn, language);
  if (next !== message) setMessage(next);
  return (
    <p role="status" className="sr-only">
      {next}
    </p>
  );
}

type Answer = ReturnType<typeof makeAnswer>;

/** A mensagem do aluno não muda depois de enviada; o idioma dela fica calculado uma vez por texto. */
const UserMessage = memo(function UserMessage({ text }: { text: string }) {
  return <div className={styles.user} lang={contentLang(text)}>{text}</div>;
});

const engineNames: Record<string, string> = { claude: "Claude", codex: "Codex" };

/** Nome do motor para a tela; um motor desconhecido aparece como veio gravado. */
export function engineLabel(engine: string): string {
  return engineNames[engine.toLowerCase()] ?? engine;
}

function Meta({
  at,
  text,
  onRetry,
  retryLabel,
  engine,
  answer,
}: {
  at: string;
  text: string | undefined;
  onRetry: (() => void) | undefined;
  retryLabel?: string;
  engine?: string | undefined;
  answer?: Answer | undefined;
}) {
  const language = useLanguage();
  const t = tutorMessages[language];
  const { copied, failed, copy } = useCopy(text ?? "");
  const answered = answer && (answer.engine || answer.model) ? answerText(answer, language) : null;

  return (
    <div className={styles.meta}>
      <span>{formatMessageTime(at, new Date(), language)}</span>
      {/* Card 247: com a flag, quem respondeu vem do fim da resposta; sem ele, o motor gravado (card 207). */}
      {answered ? (
        <span>
          <span aria-hidden="true">{answered.via}</span>
          <span className="sr-only">{answered.spoken}</span>
        </span>
      ) : engine ? (
        <span>
          <span aria-hidden="true">{t.reply.via(engineLabel(engine))}</span>
          <span className="sr-only">{t.reply.answeredBy(engineLabel(engine))}</span>
        </span>
      ) : null}
      {text !== undefined ? (
        <button type="button" className={styles.metaButton} onClick={copy}>
          <Icon name="copy" />
          {copied ? t.copied : t.copy}
        </button>
      ) : null}
      {onRetry ? (
        <button
          type="button"
          className={styles.metaButton}
          onClick={() => {
            onRetry();
            // O botão some com a resposta refeita: o foco vai para a caixa, que está sempre na tela.
            document.getElementById("message-input")?.focus();
          }}
        >
          <Icon name="retry" />
          {retryLabel ?? t.reply.redo}
        </button>
      ) : null}
      {answered?.note ? <p className={styles.answerNote}>{answered.note}</p> : null}
      {failed ? <span role="status" className={styles.copyWarning}>{t.copyFailed}</span> : null}
    </div>
  );
}

function Assistant({
  text,
  actions,
  error,
  interrupted,
  status,
  activity,
  streaming,
  busy,
  meta,
}: {
  text: string;
  actions?: ConversationEntry["actions"];
  error?: ConversationEntry["error"] | null;
  interrupted?: boolean;
  status?: string | null;
  activity?: ReactNode;
  streaming?: boolean;
  busy?: boolean;
  meta?: ReactNode;
}) {
  const language = useLanguage();
  const t = tutorMessages[language].reply;
  // No streaming o idioma só trava com texto suficiente e fica fixo até o fim; numa entrada salva vale o texto inteiro.
  const [locked, setLocked] = useState<Language>();
  const textLanguage = streaming ? stickyContentLanguage(locked, text) : (locked ?? detectContentLanguage(text));
  if (streaming && !locked && textLanguage) setLocked(textLanguage);
  // Componentes estáveis por texto: sem isso, cada token remonta os cartões (e redesenha os diagramas) de toda a conversa.
  const loginRequired = !interrupted && error?.kind === "auth";
  const components = useMemo(() => chatComponents(text, streaming === true), [text, streaming]);
  return (
    <div className={styles.assistant} aria-busy={busy ? true : undefined}>
      <div className={styles.who}>
        <BrandMark />
        Tino
      </div>
      {activity}
      {!loginRequired && text ? (
        <div className={streaming ? styles.streaming : undefined}>
          <Markdown components={components} contentLanguage={textLanguage}>{text}</Markdown>
        </div>
      ) : null}
      {actions && actions.length > 0 ? <ActionRows actions={actions} /> : null}
      {!loginRequired && status ? <p className={styles.secondary}>{status}</p> : null}
      {interrupted ? <p className={styles.secondary}>{t.interrupted}</p> : loginRequired ? <LoginSteps /> : error ? (
        <p className={styles.secondary}>{replyErrorMessage(error, text !== "", language)}{"tino" in error ? null : ` ${t.sessionAvailable}`}</p>
      ) : null}
      {meta}
    </div>
  );
}

const SavedAssistant = memo(function SavedAssistant({
  entry,
  onRetry,
  answer,
}: {
  entry: ConversationEntry;
  onRetry: (() => void) | undefined;
  answer: Answer | undefined;
}) {
  const t = useMessages(tutorMessages);
  const interrupted = entry.error?.kind === interruptedReply.kind && entry.error.message === interruptedReply.message;
  return (
    <Assistant
      text={entry.text}
      actions={entry.actions}
      error={entry.error}
      interrupted={interrupted}
      activity={entry.activity ? <Activity steps={entry.activity.steps} thinking="" ms={entry.activity.ms} busy={false} startedAt={0} /> : null}
      meta={<Meta at={entry.at} text={entry.error?.kind === "auth" ? undefined : entry.text} onRetry={onRetry} retryLabel={entry.error ? t.retry : undefined} engine={entry.engine} answer={answer} />}
    />
  );
});

export function MessageList({
  entries,
  turn,
  opening,
  openingTitle,
  suggestions,
  onSuggest,
  onRetry,
  answer,
  answering,
}: {
  entries: ConversationEntry[];
  turn: ReturnType<typeof startTurn> | null;
  opening: string | null;
  openingTitle?: string;
  suggestions?: string[];
  onSuggest?: (text: string) => void;
  onRetry?: () => void;
  /** Card 247: quem respondeu cada mensagem nesta sessão, pela hora da resposta. */
  answer?: (at: string) => Answer | undefined;
  /** O servidor ainda gera a resposta da última pergunta. */
  answering?: boolean | undefined;
}) {
  const t = useMessages(tutorMessages);
  const saved = turn ? entries.slice(0, turn.baseline) : entries;
  const unanswered = !turn && saved.at(-1)?.role === "user";
  const busy = turn ? turnBusy(turn) : false;
  const hasActivity = turn ? turn.steps.length > 0 || turn.thinking !== "" || busy : false;
  return (
    <div className={styles.list}>
      <TurnAnnouncer turn={turn} />
      {opening ? (
        <Opening title={openingTitle ?? t.screen.openingTitle} text={opening} suggestions={suggestions} onSuggest={onSuggest} />
      ) : null}
      {saved.map((entry, index) =>
        entry.role === "user" ? (
          <UserMessage key={`${entry.at}-user`} text={entry.text} />
        ) : (
          <SavedAssistant
            key={`${entry.at}-assistant`}
            entry={entry}
            onRetry={!turn && index === saved.length - 1 ? onRetry : undefined}
            answer={answer?.(entry.at)}
          />
        ),
      )}
      {unanswered && answering ? <p role="status" className={styles.secondary}>{t.reply.stillAnswering}</p> : null}
      {unanswered && !answering ? (
        <div className={styles.meta}>
          <span role="status">{t.reply.unanswered}</span>
          {onRetry ? (
            <button
              type="button"
              className={styles.metaButton}
              onClick={() => {
                onRetry();
                document.getElementById("message-input")?.focus();
              }}
            >
              <Icon name="retry" />
              {t.retry}
            </button>
          ) : null}
        </div>
      ) : null}
      {turn ? (
        <>
          <UserMessage key={`turn-user-${turn.startedAt}`} text={turn.user} />
          <Assistant
            key={`turn-${turn.startedAt}`}
            text={turnText(turn)}
            actions={turn.actions}
            error={turn.error}
            interrupted={turn.interrupted}
            status={turn.status}
            streaming={turn.running && turn.draft !== ""}
            busy={turn.running}
            meta={!turn.running && (turn.error || turn.interrupted) ? (
              <Meta at={new Date(turn.startedAt).toISOString()} text={turn.error?.kind === "auth" ? undefined : turnText(turn)} onRetry={onRetry} retryLabel={t.retry} />
            ) : undefined}
            activity={
              hasActivity ? (
                <Activity
                  key={`turn-${turn.startedAt}`}
                  steps={turn.steps}
                  thinking={turn.thinking}
                  ms={turn.lastActivityAt - turn.startedAt}
                  busy={busy}
                  startedAt={turn.startedAt}
                />
              ) : null
            }
          />
        </>
      ) : null}
    </div>
  );
}
