import type { ReactNode } from "react";
import { ScreenHeading } from "./ScreenHeading.tsx";
import styles from "./TopBar.module.css";

export function TopBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={styles.bar}>
      <ScreenHeading title={title} className={styles.title} />
      {children}
    </header>
  );
}
