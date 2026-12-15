import { interruptedReply } from "@tino/core/conversation/conversation.schema.ts";
import type { ConversationEntry } from "@tino/core";
import { memo, useMemo, useState, type ReactNode } from "react";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { BrandMark } from "../ui/BrandMark.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { ActionRows } from "./ActionRows.tsx";
import { answerText, type makeAnswer } from "./answered-by.ts";
import { Activity } from "./activity/Activity.tsx";
import { turnBusy, turnText, type startTurn } from "./chat-stream.ts";
import styles from "./MessageList.module.css";
import { formatMessageTime } from "./message-time.ts";
import { chatComponents } from "./rich/chat-components.tsx";
import { loginCommand, loginSteps, nextAnnouncement, replyErrorMessage } from "./turn-announcement.ts";
import { useCopy } from "./useCopy.ts";

/**
 * A única região viva do chat: uma frase por mudança de estado do turno. A lista não é viva; se fosse, o leitor de
 * tela releria a resposta a cada pedaço, os cartões remontados, o relógio e a troca final pelas mensagens gravadas.
 */
function TurnAnnouncer({ turn }: { turn: ReturnType<typeof startTurn> | null }) {
  const [message, setMessage] = useState("");
  const next = nextAnnouncement(message, turn);
  if (next !== message) setMessage(next);
  return (
    <p role="status" className="sr-only">
      {next}
    </p>
  );
}

type Answer = ReturnType<typeof makeAnswer>;

const engineNames: Record<string, string> = { claude: "Claude", codex: "Codex" };

/** Nome do motor para a tela; um motor desconhecido aparece como veio gravado. */
export function engineLabel(engine: string): string {
  return engineNames[engine.toLowerCase()] ?? engine;
}

function Meta({
  at,
  text,
  onRetry,
  retryLabel = "Refazer",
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
  const { copied, copy } = useCopy(text ?? "");
  const answered = answer && (answer.engine || answer.model) ? answerText(answer) : null;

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
          <span aria-hidden="true">{`via ${engineLabel(engine)}`}</span>
          <span className="sr-only">{`Respondido por ${engineLabel(engine)}`}</span>
        </span>
      ) : null}
      {text !== undefined ? (
        <button type="button" className={styles.metaButton} onClick={copy}>
          <Icon name="copy" />
          {copied ? "Copiado" : "Copiar"}
        </button>
      ) : null}
      {onRetry ? (
        <button type="button" className={styles.metaButton} onClick={onRetry}>
          <Icon name="retry" />
          {retryLabel}
        </button>
      ) : null}
      {answered?.note ? <p className={styles.answerNote}>{answered.note}</p> : null}
    </div>
  );
}

/** Passos de login com o comando à mão: copiar evita erro de digitação no Terminal. */
function LoginSteps() {
  const { copied, copy } = useCopy(loginCommand);
  return (
    <div className={styles.login}>
      <p>Entre na sua conta do Claude Code para continuar.</p>
      <Markdown>{loginSteps}</Markdown>
      <div>
        <button type="button" className={styles.metaButton} onClick={copy}>
          <Icon name="copy" />
          {copied ? "Comando copiado" : "Copiar o comando"}
        </button>
      </div>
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
          <Markdown components={components}>{text}</Markdown>
        </div>
      ) : null}
      {actions && actions.length > 0 ? <ActionRows actions={actions} /> : null}
      {!loginRequired && status ? <p className={styles.secondary}>{status}</p> : null}
      {interrupted ? <p className={styles.secondary}>Interrompido</p> : loginRequired ? <LoginSteps /> : error ? (
        <p className={styles.secondary}>{replyErrorMessage(error, text !== "")} A sessão de hoje continua disponível.</p>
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
  const interrupted = entry.error?.kind === interruptedReply.kind && entry.error.message === interruptedReply.message;
  return (
    <Assistant
      text={entry.text}
      actions={entry.actions}
      error={entry.error}
      interrupted={interrupted}
      activity={entry.activity ? <Activity steps={entry.activity.steps} thinking="" ms={entry.activity.ms} busy={false} startedAt={0} /> : null}
      meta={<Meta at={entry.at} text={entry.error?.kind === "auth" ? undefined : entry.text} onRetry={onRetry} retryLabel={entry.error ? "Tentar de novo" : undefined} engine={entry.engine} answer={answer} />}
    />
  );
});

export function MessageList({
  entries,
  turn,
  opening,
  onRetry,
  answer,
}: {
  entries: ConversationEntry[];
  turn: ReturnType<typeof startTurn> | null;
  opening: string | null;
  onRetry?: () => void;
  /** Card 247: quem respondeu cada mensagem nesta sessão, pela hora da resposta. */
  answer?: (at: string) => Answer | undefined;
}) {
  const saved = turn ? entries.slice(0, turn.baseline) : entries;
  const busy = turn ? turnBusy(turn) : false;
  const hasActivity = turn ? turn.steps.length > 0 || turn.thinking !== "" || busy : false;
  return (
    <div className={styles.list}>
      <TurnAnnouncer turn={turn} />
      {opening ? (
        <>
          <Assistant text={opening} />
          <div>
            <Button variant="primary" onClick={() => document.getElementById("message-input")?.focus()}>
              Escrever mensagem
            </Button>
          </div>
        </>
      ) : null}
      {saved.map((entry, index) =>
        entry.role === "user" ? (
          <div key={`${entry.at}-user`} className={styles.user}>
            {entry.text}
          </div>
        ) : (
          <SavedAssistant
            key={`${entry.at}-assistant`}
            entry={entry}
            onRetry={!turn && index === saved.length - 1 ? onRetry : undefined}
            answer={answer?.(entry.at)}
          />
        ),
      )}
      {turn ? (
        <>
          <div className={styles.user}>{turn.user}</div>
          <Assistant
            text={turnText(turn)}
            actions={turn.actions}
            error={turn.error}
            interrupted={turn.interrupted}
            status={turn.status}
            streaming={turn.running && turn.draft !== ""}
            busy={turn.running}
            meta={!turn.running && (turn.error || turn.interrupted) ? (
              <Meta at={new Date(turn.startedAt).toISOString()} text={turn.error?.kind === "auth" ? undefined : turnText(turn)} onRetry={onRetry} retryLabel="Tentar de novo" />
            ) : undefined}
            activity={
              hasActivity ? (
                <Activity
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
