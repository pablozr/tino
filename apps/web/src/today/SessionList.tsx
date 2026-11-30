import type { SessionItem } from "@tino/core";
import { Icon } from "../ui/Icon.tsx";
import { ListRow } from "../ui/ListRow.tsx";
import { formatMinutes } from "./format.ts";
import styles from "./SessionList.module.css";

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
        <ListRow
          key={item.id}
          selected={item.id === selectedId}
          onClick={() => {
            onSelect(item.id);
            onOpen(item);
          }}
          className={styles.row}
        >
          <Icon name={item.status === "done" ? "check" : item.id === currentId ? "circleProgress" : "circle"} />
          <span className={styles.title}>{item.title}</span>
          <span className={styles.subtitle}>{item.subtitle}</span>
          <Icon name={item.kind === "recall" ? "recall" : "book"} className={styles.kind} />
          <span className={styles.minutes}>{formatMinutes(item.minutes)}</span>
        </ListRow>
      ))}
    </ol>
  );
}
