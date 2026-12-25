import type { ReactNode } from "react";
import { ScreenHeading } from "./ScreenHeading.tsx";
import styles from "./TopBar.module.css";

/**
 * `titleLang`: quando o título é conteúdo (o nome do curso no Estudo), o idioma do próprio texto.
 * `large`: o título abre a página, no tamanho de capítulo.
 */
export function TopBar({ title, titleLang, large = false, children }: { title: string; titleLang?: string | undefined; large?: boolean; children?: ReactNode }) {
  return (
    <header className={large ? `${styles.bar} ${styles.large}` : styles.bar}>
      <ScreenHeading title={title} className={styles.title} lang={titleLang} />
      {children}
    </header>
  );
}
