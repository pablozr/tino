import { detectContentLanguage } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { BrandMark } from "../ui/BrandMark.tsx";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { tutorMessages } from "./messages.ts";
import styles from "./Opening.module.css";

/** A conversa vazia: uma pergunta grande e, se houver, pedidos prontos que vão para a caixa sem enviar. */
export function Opening({ title, text, suggestions = [], onSuggest }: {
  title: string;
  text: string;
  suggestions?: string[] | undefined;
  onSuggest?: ((text: string) => void) | undefined;
}) {
  const t = useMessages(tutorMessages);
  return (
    <div className={styles.opening}>
      <BrandMark />
      <p className={styles.title}>{title}</p>
      <div className={styles.text}>
        <Markdown contentLanguage={detectContentLanguage(text)}>{text}</Markdown>
      </div>
      {onSuggest && suggestions.length > 0 ? (
        <ul className={styles.suggestions}>
          {suggestions.map((suggestion) => (
            <li key={suggestion}>
              <button type="button" className={styles.suggestion} onClick={() => onSuggest(suggestion)}>
                {/* Um pedido que a pessoa completa termina em ":" na caixa e em "…" aqui. */}
                {suggestion.replace(/: $/, "…")}
                <Icon name="send" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Button variant="primary" onClick={() => document.getElementById("message-input")?.focus()}>
          {t.reply.write}
        </Button>
      )}
    </div>
  );
}
