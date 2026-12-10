import { useMemo } from "react";
import { chatComponents } from "../tutor/rich/chat-components.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./ExampleCallout.module.css";

export function ExampleCallout({ example }: { example: string }) {
  const components = useMemo(() => chatComponents(example, false), [example]);
  return (
    <aside id="exemplo" aria-label="Exemplo" className={styles.callout}>
      <div className={styles.label}>
        <Icon name="book" />
        Exemplo
      </div>
      <div className={styles.text}>
        <Markdown highlight components={components}>{example}</Markdown>
      </div>
    </aside>
  );
}
