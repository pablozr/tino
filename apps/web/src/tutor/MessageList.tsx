import type { ConversationEntry } from "@tino/core";
import { memo, useMemo, type ReactNode } from "react";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { ActionRows } from "./ActionRows.tsx";
import { Activity } from "./activity/Activity.tsx";
import { turnBusy, turnText, type startTurn } from "./chat-stream.ts";
import styles from "./MessageList.module.css";
import { formatMessageTime } from "./message-time.ts";
import { chatComponents } from "./rich/chat-components.tsx";
import { useCopy } from "./useCopy.ts";

const reasons = {
  limit: "o limite da assinatura foi atingido",
  auth: "não foi possível entrar com a assinatura",
  network: "sem conexão com o serviço",
  invalid: "a resposta veio em formato inválido",
  timeout: "a resposta demorou demais",
  unknown: "erro inesperado",
};

function Meta({ at, text, onRetry, retryLabel = "Refazer" }: { at: string; text: string; onRetry: (() => void) | undefined; retryLabel?: string }) {
  const { copied, copy } = useCopy(text);

  return (
    <div className={styles.meta}>
      <span>{formatMessageTime(at, new Date())}</span>
      <button type="button" className={styles.metaButton} onClick={copy}>
        <Icon name="copy" />
        {copied ? "Copiado" : "Copiar"}
      </button>
      {onRetry ? (
        <button type="button" className={styles.metaButton} onClick={onRetry}>
          <Icon name="retry" />
          {retryLabel}
        </button>
      ) : null}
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
  meta,
}: {
  text: string;
  actions?: ConversationEntry["actions"];
  error?: ConversationEntry["error"] | null;
  interrupted?: boolean;
  status?: string | null;
  activity?: ReactNode;
  streaming?: boolean;
  meta?: ReactNode;
}) {
  // Componentes estáveis por texto: sem isso, cada token remonta os cartões (e redesenha os diagramas) de toda a conversa.
  const components = useMemo(() => chatComponents(text, streaming === true), [text, streaming]);
  return (
    <div className={styles.assistant}>
      <div className={styles.who}>
        <Icon name="logo" />
        Tino
      </div>
      {activity}
      {text ? (
        <div className={streaming ? styles.streaming : undefined}>
          <Markdown components={components}>{text}</Markdown>
        </div>
      ) : null}
      {actions && actions.length > 0 ? <ActionRows actions={actions} /> : null}
      {status ? <p className={styles.secondary}>{status}</p> : null}
      {interrupted ? <p className={styles.secondary}>Interrompido</p> : error ? (
        <p className={styles.secondary}>{text ? "A resposta parou no meio" : "O orientador não respondeu"}: {reasons[error.kind]}. A sessão de hoje continua disponível.</p>
      ) : null}
      {meta}
    </div>
  );
}

const SavedAssistant = memo(function SavedAssistant({ entry, onRetry }: { entry: ConversationEntry; onRetry: (() => void) | undefined }) {
  return (
    <Assistant
      text={entry.text}
      actions={entry.actions}
      error={entry.error}
      activity={entry.activity ? <Activity steps={entry.activity.steps} thinking="" ms={entry.activity.ms} busy={false} startedAt={0} /> : null}
      meta={<Meta at={entry.at} text={entry.text} onRetry={onRetry} retryLabel={entry.error ? "Tentar de novo" : undefined} />}
    />
  );
});

export function MessageList({
  entries,
  turn,
  opening,
  onRetry,
}: {
  entries: ConversationEntry[];
  turn: ReturnType<typeof startTurn> | null;
  opening: string | null;
  onRetry?: () => void;
}) {
  const saved = turn ? entries.slice(0, turn.baseline) : entries;
  const busy = turn ? turnBusy(turn) : false;
  const hasActivity = turn ? turn.steps.length > 0 || turn.thinking !== "" || busy : false;
  return (
    <div className={styles.list} aria-live="polite">
      {opening ? <Assistant text={opening} /> : null}
      {saved.map((entry, index) =>
        entry.role === "user" ? (
          <div key={`${entry.at}-user`} className={styles.user}>
            {entry.text}
          </div>
        ) : (
          <SavedAssistant key={`${entry.at}-assistant`} entry={entry} onRetry={!turn && index === saved.length - 1 ? onRetry : undefined} />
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
            meta={!turn.running && (turn.error || turn.interrupted) ? (
              <Meta at={new Date(turn.startedAt).toISOString()} text={turnText(turn)} onRetry={onRetry} retryLabel="Tentar de novo" />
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
