import { useRef, useState } from "react";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { boardMessages } from "./messages.ts";
import styles from "./SaveInterest.module.css";
import { useSaveInterest } from "./useSaved.ts";

/**
 * Botão "Guardar link" com o painel do campo. Pelo teclado (card 264, WCAG 2.4.3): Esc fecha de qualquer ponto do
 * painel; Esc, Cancelar e guardar devolvem o foco ao botão; o painel fecha quando o Tab leva o foco para fora dele
 * e do botão, sem apagar o texto digitado.
 */
export function SaveInterest() {
  const copy = boardMessages[useLanguage()];
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const save = useSaveInterest();
  const trigger = useRef<HTMLButtonElement>(null);

  useHotkey(["g", "G"], (event) => {
    event.preventDefault();
    setOpen(true);
  });

  function close() {
    setOpen(false);
    save.reset();
  }

  function closeAndReturn() {
    close();
    trigger.current?.focus();
  }

  function submit() {
    const trimmed = text.trim();
    if (!trimmed || save.isPending) return;
    save.mutate(trimmed, {
      onSuccess: () => {
        setText("");
        setOpen(false);
        trigger.current?.focus();
      },
    });
  }

  return (
    <div className={styles.anchor}>
      <Button ref={trigger} aria-expanded={open} aria-keyshortcuts="G" onClick={() => (open ? close() : setOpen(true))}>
        <Icon name="plus" />
        {copy.saveLink} <Kbd hidden>G</Kbd>
      </Button>
      {open ? (
        <div
          className={styles.popover}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeAndReturn();
          }}
          onBlur={(event) => {
            // Sem destino (a janela perdeu o foco), o painel fica como está.
            const next = event.relatedTarget;
            if (next && !event.currentTarget.contains(next) && next !== trigger.current) close();
          }}
        >
          <input
            autoFocus
            aria-label={copy.saveInput}
            className={styles.input}
            value={text}
            // Só leitura, e não desligado: assim o foco fica no campo, e o Esc fecha o painel mesmo se guardar falhar.
            readOnly={save.isPending}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submit();
            }}
          />
          <span className={styles.hint}>{copy.saveHint}</span>
          {save.isError ? <span className={styles.error}>{copy.saveError}</span> : null}
          <div className={styles.actions}>
            <Button onClick={closeAndReturn}>
              {copy.cancel} <Kbd>Esc</Kbd>
            </Button>
            <Button variant="primary" aria-disabled={save.isPending} onClick={submit}>
              {save.isPending ? copy.saving : copy.save} {save.isPending ? null : <Kbd>Enter</Kbd>}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
