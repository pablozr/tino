import type { SessionItem } from "@tino/core";
import { Icon } from "../ui/Icon.tsx";
import { ListRow } from "../ui/ListRow.tsx";
import { formatMinutes } from "./format.ts";
import styles from "./SessionList.module.css";

/** Seletor do botão de uma linha, para o Hoje levar o foco junto quando j/k ou as setas trocam a linha. */
export function sessionRowSelector(id: string): string {
  return `[data-session-row="${CSS.escape(id)}"]`;
}

export function SessionList({
  items,
  selectedId,
  currentId,
  onSelect,
  onOpen,
}: {
  items: SessionItem[];
  selectedId: string | undefined;
  currentId: string | undefined;
  onSelect: (id: string) => void;
  onOpen: (item: SessionItem) => void;
}) {
  return (
    <ol className={styles.list}>
      {items.map((item) => (
        <ListRow key={item.id} selected={item.id === selectedId} className={styles.row}>
          {/* Cada linha é um botão: entra no Tab e abre com Enter ou Espaço, como o clique. */}
          <button
            type="button"
            className={styles.open}
            data-session-row={item.id}
            onFocus={() => onSelect(item.id)}
            onClick={() => {
              onSelect(item.id);
              onOpen(item);
            }}
          >
            <Icon name={item.status === "done" ? "check" : item.id === currentId ? "circleProgress" : "circle"} />
            <span className={styles.title}>{item.title}</span>
            <span className={styles.subtitle}>{item.subtitle}</span>
            <Icon name={item.kind === "lesson" ? "book" : "recall"} className={styles.kind} />
            <span className={styles.minutes}>{formatMinutes(item.minutes)}</span>
          </button>
        </ListRow>
      ))}
    </ol>
  );
}
