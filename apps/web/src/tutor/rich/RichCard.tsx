import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMessages } from "../../language/language.ts";
import { tutorMessages } from "../messages.ts";
import { trapTab } from "./focusTrap.ts";
import { Icon } from "../../ui/Icon.tsx";
import { useCopy } from "../useCopy.ts";
import styles from "./rich.module.css";

export function RichCard({ title, icon, copyText, children }: { title: string; icon: "note" | "board" | "lesson"; copyText: string; children: ReactNode }) {
  const t = useMessages(tutorMessages);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { copied, failed, copy } = useCopy(copyText);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <div className={styles.card}>
      <div className={styles.cardHead}>
        <Icon name={icon} />
        <span>{title}</span>
        <div className={styles.acts}>
          <button type="button" className={styles.act} onClick={() => setOpen(true)}>
            <Icon name="expand" />
            {t.rich.expand}
          </button>
          <button type="button" className={styles.act} onClick={copy}>
            <Icon name="copy" />
            {copied ? t.copied : t.copy}
          </button>
        </div>
      </div>
      <span role="status" className={failed ? styles.copyWarning : "sr-only"}>
        {copied ? t.copied : failed ? t.copyFailed : ""}
      </span>
      <div className={styles.cardBody}>{children}</div>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label={title}
        onClose={() => setOpen(false)}
        onKeyDown={(event) => {
          // O diálogo nativo fecha com Esc. A mesma tecla não deve parar a resposta.
          if (event.key === "Escape") event.stopPropagation();
          trapTab(event);
        }}
      >
        <div className={styles.cardHead}>
          <span>{title}</span>
          <div className={styles.acts}>
            <button type="button" className={styles.act} onClick={() => dialog.current?.close()}>
              <Icon name="close" />
              {t.rich.close}
            </button>
          </div>
        </div>
        {open ? <div className={styles.cardBody}>{children}</div> : null}
      </dialog>
    </div>
  );
}
