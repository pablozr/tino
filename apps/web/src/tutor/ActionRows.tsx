import type { AgentAction } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { Icon } from "../ui/Icon.tsx";
import { ListRow } from "../ui/ListRow.tsx";
import styles from "./ActionRows.module.css";

const targetIcons = { course: "book", lesson: "lesson", session: "today", plan: "board", profile: "tutor", saved: "link" } as const;
const verbs = { created: "Criou", changed: "Alterou", saved: "Guardou", resolved: "Resolveu", discarded: "Descartou" };
const verbIcons = { saved: "plus", resolved: "check" } as const;

export function ActionRows({ actions }: { actions: AgentAction[] }) {
  return (
    <ul aria-label="Alterações feitas" className={styles.list}>
      {actions.map((action, index) => {
        const content = (
          <>
            <Icon name={action.verb === "saved" || action.verb === "resolved" ? verbIcons[action.verb] : targetIcons[action.target]} className={styles.secondary} />
            <span className={`${styles.verb} ${styles.secondary}`}>{verbs[action.verb]}</span>
            <span className={styles.label}>{action.label}</span>
            {action.detail ? <span className={`${styles.detail} ${styles.secondary}`}>{action.detail}</span> : null}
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
