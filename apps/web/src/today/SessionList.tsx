import type { SessionItem } from "@tino/core";
import { useId } from "react";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { ListRow } from "../ui/ListRow.tsx";
import { formatMinutes } from "./format.ts";
import { todayMessages } from "./messages.ts";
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
  const baseId = useId();
  const text = todayMessages[useLanguage()];
  return (
    <ol className={styles.list}>
      {items.map((item, index) => {
        const subtitleId = item.subtitle ? `${baseId}-${index}` : undefined;
        return (
          <ListRow key={item.id} selected={item.id === selectedId} className={styles.row}>
            {/* Cada linha é um botão: abre com Enter ou Espaço, como o clique. */}
            <button
              type="button"
              className={styles.open}
              aria-keyshortcuts="ArrowUp ArrowDown"
              data-session-row={item.id}
              aria-describedby={subtitleId}
              onFocus={() => onSelect(item.id)}
              onClick={() => {
                onSelect(item.id);
                onOpen(item);
              }}
            >
              <Icon name={item.status === "done" ? "check" : item.id === currentId ? "circleProgress" : "circle"} />
              <span className={styles.title}>{item.title}</span>
              {/* O ícone de estado é só visual; o leitor de tela ouve se o item já foi feito ou é o próximo. */}
              {item.status === "done" ? <span className="sr-only">{text.itemDone}</span> : item.id === currentId ? <span className="sr-only">{text.nextItem}</span> : null}
              <Icon name={item.kind === "lesson" ? "book" : "recall"} className={styles.kind} />
              <span className={styles.minutes}>{formatMinutes(item.minutes)}</span>
              {/* O subtítulo fica na linha de baixo e entra como descrição: o nome lido é só título, estado e minutos (card 204). */}
              {item.subtitle ? (
                <span id={subtitleId} className={styles.subtitle} aria-hidden="true">
                  {item.subtitle}
                </span>
              ) : null}
            </button>
          </ListRow>
        );
      })}
    </ol>
  );
}
