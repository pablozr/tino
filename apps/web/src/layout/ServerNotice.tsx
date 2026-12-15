import { useMessages } from "../language/language.ts";
import { layoutMessages } from "./messages.ts";
import styles from "./ServerNotice.module.css";

/** Aparece quando o servidor não responde há um tempo; no desktop, aponta o "Tentar religar" da bandeja. */
export function ServerNotice({ port, desktop }: { port: number | null; desktop: boolean }) {
  const text = useMessages(layoutMessages).server;
  return (
    <div className={styles.notice} role="alert">
      <p className={styles.title}>{text.title}</p>
      <p className={styles.body}>
        {text.body(port)} {desktop ? text.desktopHint : text.browserHint}
      </p>
    </div>
  );
}
