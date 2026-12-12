import type { ReactNode } from "react";
import buttons from "./Button.module.css";
import styles from "./EmptyState.module.css";

export function EmptyState({ children, href, action, compact = false }: {
  children: ReactNode;
  href: string;
  action: string;
  compact?: boolean;
}) {
  return (
    <div className={compact ? styles.compact : styles.empty}>
      <p>{children}</p>
      <a href={href} className={compact ? styles.link : `${buttons.button} ${buttons.primary} ${styles.action}`}>{action}</a>
    </div>
  );
}
