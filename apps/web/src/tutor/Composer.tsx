import { useState } from "react";
import { Icon } from "../ui/Icon.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Composer.module.css";

export function Composer({
  initialDraft,
  placeholder = "Diga o que quer estudar ou cole um link",
  running,
  onSend,
  onStop,
}: {
  initialDraft: string;
  placeholder?: string;
  running: boolean;
  onSend: (message: string) => void;
  onStop: () => void;
}) {
  const [draft, setDraft] = useState(initialDraft);
  useHotkey(["Escape"], () => running && onStop(), true);

  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault();
        if (running) return onStop();
        const message = draft.trim();
        if (!message) return;
        setDraft("");
        onSend(message);
      }}
    >
      <input
        type="text"
        aria-label="Mensagem"
        placeholder={placeholder}
        className={styles.input}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type="submit" aria-label={running ? "Parar" : "Enviar"} className={styles.send} disabled={!running && !draft.trim()}>
        <Icon name={running ? "stop" : "send"} />
      </button>
    </form>
  );
}
