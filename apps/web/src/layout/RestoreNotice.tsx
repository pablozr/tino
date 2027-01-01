import { routeHref } from "../app/routes.ts";
import { useMessages } from "../language/language.ts";
import { layoutMessages } from "./messages.ts";
import styles from "./VaultIssuesNotice.module.css";

/** Fica até a pessoa restaurar uma cópia por inteiro: enquanto isso os estudos podem misturar duas datas. */
export function RestoreNotice() {
  const text = useMessages(layoutMessages).restore;
  return (
    <section className={styles.notice} role="alert" aria-label={text.title}>
      <p className={styles.title}>{text.title}</p>
      <p className={styles.body}>{text.body}</p>
      <p className={styles.body}>
        <a href={routeHref({ screen: "settings" })}>{text.open}</a>
      </p>
    </section>
  );
}
