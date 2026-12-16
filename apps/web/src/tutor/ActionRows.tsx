import type { AgentAction } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import { ListRow } from "../ui/ListRow.tsx";
import styles from "./ActionRows.module.css";
import { tutorMessages } from "./messages.ts";

const targetIcons = { course: "book", lesson: "lesson", session: "today", plan: "board", profile: "tutor", saved: "link" } as const;
const verbIcons = { saved: "plus", resolved: "check" } as const;

export function ActionRows({ actions }: { actions: AgentAction[] }) {
  const t = useMessages(tutorMessages).actions;
  return (
    <ul aria-label={t.label} className={styles.list}>
      {actions.map((action, index) => {
        const content = (
          <>
            <Icon name={action.verb === "saved" || action.verb === "resolved" ? verbIcons[action.verb] : targetIcons[action.target]} className={styles.secondary} />
            <span className={`${styles.verb} ${styles.secondary}`}>{t.verbs[action.verb]}</span>
            <span className={styles.text}>
              <span className={styles.label} lang={contentLang(action.label)}>{action.label}</span>
              {action.detail ? <span className={`${styles.detail} ${styles.secondary}`} lang={contentLang(action.detail)}>{action.detail}</span> : null}
            </span>
          </>
        );
        return (
          <ListRow key={`${action.label}-${index}`} className={styles.row}>
            {action.link ? (
              <a href={routeHref(action.link)} className={styles.content}>
                {content}
              </a>
            ) : (
              <div className={styles.content}>{content}</div>
            )}
          </ListRow>
        );
      })}
    </ul>
  );
}
