import type { ReactNode } from "react";
import styles from "./Kbd.module.css";

/** `hidden`: o atalho fica só para os olhos; quem o anuncia é o aria-keyshortcuts do botão, e o nome lido não leva o "1" ou o "Alt 1". */
export function Kbd({ children, hidden = false }: { children: ReactNode; hidden?: boolean }) {
  return (
    <kbd className={styles.kbd} aria-hidden={hidden || undefined}>
      {children}
    </kbd>
  );
}
