import type { ReactNode } from "react";
import { ScreenHeading } from "./ScreenHeading.tsx";
import styles from "./TopBar.module.css";

/** `titleLang`: quando o título é conteúdo (o nome do curso no Estudo), o idioma do próprio texto. */
export function TopBar({ title, titleLang, children }: { title: string; titleLang?: string | undefined; children?: ReactNode }) {
  return (
    <header className={styles.bar}>
      <ScreenHeading title={title} className={styles.title} lang={titleLang} />
      {children}
    </header>
  );
}
