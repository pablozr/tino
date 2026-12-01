import type { ReactNode } from "react";
import { RichCard } from "./RichCard.tsx";
import styles from "./rich.module.css";

export function TableCard({ copyText, children }: { copyText: string; children: ReactNode }) {
  return (
    <RichCard title="Tabela" icon="board" copyText={copyText}>
      <div className={styles.tableWrap}>
        <table>{children}</table>
      </div>
    </RichCard>
  );
}
