import { useState } from "react";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./SaveInterest.module.css";
import { useSaveInterest } from "./useSaved.ts";

export function SaveInterest() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const save = useSaveInterest();

  useHotkey(["g", "G"], (event) => {
    event.preventDefault();
    setOpen(true);
  });

  function close() {
    setOpen(false);
    save.reset();
  }

  function submit() {
    const trimmed = text.trim();
    if (!trimmed || save.isPending) return;
    save.mutate(trimmed, {
      onSuccess: () => {
        setText("");
        setOpen(false);
      },
    });
  }

  return (
    <div className={styles.anchor}>
      <Button aria-expanded={open} aria-keyshortcuts="G" onClick={() => (open ? close() : setOpen(true))}>
        <Icon name="plus" />
        Guardar link <Kbd hidden>G</Kbd>
      </Button>
      {open ? (
        <div className={styles.popover}>
          <input
            autoFocus
            aria-label="Link ou assunto"
            className={styles.input}
            value={text}
            disabled={save.isPending}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
              if (event.key === "Escape") close();
            }}
          />
          <span className={styles.hint}>Link ou o que te interessou. O orientador traz isso na conversa.</span>
          {save.isError ? <span className={styles.error}>Não foi possível guardar.</span> : null}
          <div className={styles.actions}>
            <Button onClick={close}>
              Cancelar <Kbd>Esc</Kbd>
            </Button>
            <Button variant="primary" disabled={save.isPending} onClick={submit}>
              {save.isPending ? "Guardando…" : "Guardar"} {save.isPending ? null : <Kbd>Enter</Kbd>}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
