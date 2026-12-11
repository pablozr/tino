import { useState } from "react";
import { flags } from "../flags.ts";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Composer.module.css";
import { ModelPicker } from "./ModelPicker.tsx";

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

  function submit() {
    if (running) return onStop();
    const message = draft.trim();
    if (!message) return;
    setDraft("");
    onSend(message);
  }

  return (
    <div className={styles.wrap}>
      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <textarea
          rows={1}
          aria-label="Mensagem"
          placeholder={placeholder}
          className={styles.input}
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!running) submit();
          }}
        />
        <div className={styles.tools}>
          {flags.enginePicker ? <ModelPicker /> : null}
          <button
            type="submit"
            aria-label={running ? "Parar" : "Enviar"}
            className={running ? `${styles.send} ${styles.stop}` : styles.send}
            disabled={!running && !draft.trim()}
          >
            <Icon name={running ? "stop" : "send"} />
          </button>
        </div>
      </form>
      <p className={styles.hint}>
        <span><Kbd>Enter</Kbd> enviar</span>
        <span><Kbd>Shift Enter</Kbd> nova linha</span>
        <span><Kbd>Esc</Kbd> parar</span>
      </p>
    </div>
  );
}
