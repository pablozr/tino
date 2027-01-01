import type { AgentAction } from "@tino/core";
import { routeHref } from "../app/routes.ts";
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
              <span className={styles.label}>{action.label}</span>
              {action.detail ? <span className={`${styles.detail} ${styles.secondary}`}>{action.detail}</span> : null}
            </span>
          </>
        );
        return (
          <ListRow key={`${action.label}-${index}`} className={styles.row}>
            {action.link ? (
              // Conversas gravadas ainda apontam para o quadro, que virou Rumo.
              <a href={routeHref(action.link.screen === "board" ? { screen: "direction" } : action.link)} className={styles.content}>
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
