import type { ReactNode } from "react";
import { Icon } from "../../ui/Icon.tsx";
import styles from "./rich.module.css";

export function Callout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.callout}>
      <Icon name="info" />
      <div className={styles.calloutBody}>{children}</div>
    </div>
  );
}
