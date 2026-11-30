import type { ReactNode } from "react";
import styles from "./TopBar.module.css";

export function TopBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={styles.bar}>
      <span className={styles.title}>{title}</span>
      {children}
    </header>
  );
}
