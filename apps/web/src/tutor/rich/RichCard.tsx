import { useEffect, useRef, useState, type ReactNode } from "react";
import { trapTab } from "../../ui/focusTrap.ts";
import { Icon } from "../../ui/Icon.tsx";
import { useCopy } from "../useCopy.ts";
import styles from "./rich.module.css";

export function RichCard({ title, icon, copyText, children }: { title: string; icon: "note" | "board" | "lesson"; copyText: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { copied, copy } = useCopy(copyText);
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
            Ampliar
          </button>
          <button type="button" className={styles.act} onClick={copy}>
            <Icon name="copy" />
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      </div>
      <span role="status" className="sr-only">
        {copied ? "Copiado" : ""}
      </span>
      <div className={styles.cardBody}>{children}</div>
      <dialog ref={dialog} className={styles.dialog} aria-label={title} onClose={() => setOpen(false)} onKeyDown={trapTab}>
        <div className={styles.cardHead}>
          <span>{title}</span>
          <div className={styles.acts}>
            <button type="button" className={styles.act} onClick={() => dialog.current?.close()}>
              <Icon name="close" />
              Fechar
            </button>
          </div>
        </div>
        {open ? <div className={styles.cardBody}>{children}</div> : null}
      </dialog>
    </div>
  );
}
