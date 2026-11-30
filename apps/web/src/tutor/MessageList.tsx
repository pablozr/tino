import type { ConversationEntry } from "@tino/core";
import { Markdown } from "../ui/Markdown.tsx";
import { ActionRows } from "./ActionRows.tsx";
import type { startTurn } from "./chat-stream.ts";
import styles from "./MessageList.module.css";

const reasons = {
  limit: "o limite da assinatura foi atingido",
  auth: "não foi possível entrar com a assinatura",
  network: "sem conexão com o serviço",
  invalid: "a resposta veio em formato inválido",
  timeout: "a resposta demorou demais",
  unknown: "erro inesperado",
};

function Assistant({
  text,
  actions,
  error,
  status,
}: {
  text: string;
  actions?: ConversationEntry["actions"];
  error?: ConversationEntry["error"] | null;
  status?: string | null;
}) {
  return (
    <div className={styles.assistant}>
      {text ? <Markdown>{text}</Markdown> : null}
      {actions && actions.length > 0 ? <ActionRows actions={actions} /> : null}
      {status ? <p className={styles.secondary}>{status}</p> : null}
      {error ? (
        <p className={styles.secondary}>O orientador não respondeu: {reasons[error.kind]}. A sessão de hoje continua disponível.</p>
      ) : null}
    </div>
  );
}

export function MessageList({
  entries,
  turn,
  opening,
}: {
  entries: ConversationEntry[];
  turn: ReturnType<typeof startTurn> | null;
  opening: string | null;
}) {
  const saved = turn ? entries.slice(0, turn.baseline) : entries;
  return (
    <div className={styles.list} aria-live="polite">
      {opening ? <Assistant text={opening} /> : null}
      {saved.map((entry) =>
        entry.role === "user" ? (
          <div key={`${entry.at}-user`} className={styles.user}>
            {entry.text}
          </div>
        ) : (
          <Assistant key={`${entry.at}-assistant`} text={entry.text} actions={entry.actions} error={entry.error} />
        ),
      )}
      {turn ? (
        <>
          <div className={styles.user}>{turn.user}</div>
          <Assistant
            text={turn.text}
            actions={turn.actions}
            error={turn.error}
            status={turn.status ?? (turn.running && !turn.text ? "Respondendo…" : null)}
          />
        </>
      ) : null}
    </div>
  );
}
