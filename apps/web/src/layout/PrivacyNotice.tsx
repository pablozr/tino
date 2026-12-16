import { useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./PrivacyNotice.module.css";

/** O que fica no computador e o que sai, em poucas linhas, a partir de docs/mapa-privacidade.md. Fechado por padrão. */
export function PrivacyNotice() {
  const text = useMessages(layoutMessages).privacy;
  return (
    <details className={styles.privacy}>
      <summary>
        <Icon name="chevron" className={styles.chevron} />
        {text.title}
      </summary>
      <ul className={styles.list}>
        <li>{text.local}</li>
        <li>{text.sent}</li>
        <li>{text.web}</li>
      </ul>
      <a className={styles.link} href={text.fullMapUrl} target="_blank" rel="noopener noreferrer">
        {text.fullMap}
      </a>
    </details>
  );
}
