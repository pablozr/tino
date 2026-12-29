import type { Language, SessionItem } from "@tino/core";
import { useId } from "react";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { ListRow } from "../ui/ListRow.tsx";
import { formatMinutes } from "./format.ts";
import { todayMessages } from "./messages.ts";
import styles from "./SessionList.module.css";

/** "Revisão: Replicação com líder" ou "Review: Leader replication": o prefixo é da interface, o resto é o título da aula. */
export function titleParts(item: SessionItem, language: Language): { prefix?: string; text: string } {
  if (item.kind === "review") {
    // O título pode vir no idioma antigo por um instante depois da troca; os dois prefixos são reconhecidos.
    for (const source of ["pt", "en"] as const) {
      const prefix = `${todayMessages[source].reviewPrefix} `;
      if (item.title.startsWith(prefix)) {
        return { prefix: todayMessages[language].reviewPrefix, text: item.title.slice(prefix.length) };
      }
    }
  }
  return { text: item.title };
}

/** "Aula 04 · resumo" ou "Lesson 04 · summary": o rótulo da aula é da interface; o resumo é conteúdo. */
function subtitleParts(subtitle: string): { prefix?: string; text: string } {
  const separator = " · ";
  const index = subtitle.indexOf(separator);
  if (index === -1) return { text: subtitle };
  return { prefix: subtitle.slice(0, index), text: subtitle.slice(index + separator.length) };
}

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
  const language = useLanguage();
  const text = todayMessages[language];
  return (
    <ol className={styles.list}>
      {items.map((item, index) => {
        const subtitleId = item.subtitle ? `${baseId}-${index}` : undefined;
        const title = titleParts(item, language);
        const subtitle = item.subtitle ? subtitleParts(item.subtitle) : undefined;
        // O resumo da aula é a pista para um título curto ("Consenso"); título com idioma próprio não muda.
        const titleLang = contentLang(title.text, subtitle?.text);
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
              <span className={styles.title}>
                {title.prefix ? (
                  <>
                    <span>{title.prefix}</span>{" "}
                    <span lang={titleLang}>{title.text}</span>
                  </>
                ) : (
                  <span lang={titleLang}>{title.text}</span>
                )}
              </span>
              {/* O ícone de estado é só visual; o leitor de tela ouve se o item já foi feito ou é o próximo. */}
              {item.status === "done" ? <span className="sr-only">{text.itemDone}</span> : item.id === currentId ? <span className="sr-only">{text.nextItem}</span> : null}
              <Icon name={item.kind === "lesson" ? "book" : "recall"} className={styles.kind} />
              <span className={styles.minutes}>{formatMinutes(item.minutes)}</span>
              {/* O subtítulo fica na linha de baixo e entra como descrição: o nome lido é só título, estado e minutos (card 204). */}
              {subtitle ? (
                <span id={subtitleId} className={styles.subtitle} aria-hidden="true">
                  {subtitle.prefix ? (
                    <>
                      <span>{subtitle.prefix} · </span>
                      <span lang={contentLang(subtitle.text, title.text)}>{subtitle.text}</span>
                    </>
                  ) : (
                    <span lang={contentLang(subtitle.text, title.text)}>{subtitle.text}</span>
                  )}
                </span>
              ) : null}
            </button>
          </ListRow>
        );
      })}
    </ol>
  );
}
