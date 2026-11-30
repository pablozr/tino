import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./ExampleCallout.module.css";

export function ExampleCallout({ example }: { example: string }) {
  return (
    <aside id="exemplo" aria-label="Exemplo" className={styles.callout}>
      <Icon name="book" className={styles.icon} />
      <div className={styles.text}>
        <Markdown>{example}</Markdown>
      </div>
    </aside>
  );
}
