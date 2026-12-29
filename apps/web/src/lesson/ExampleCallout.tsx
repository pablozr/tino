import { useMemo } from "react";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useMessages } from "../language/language.ts";
import { chatComponents } from "../tutor/rich/chat-components.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./ExampleCallout.module.css";
import { lessonMessages } from "./messages.ts";

export function ExampleCallout({ example }: { example: string }) {
  const t = useMessages(lessonMessages);
  const { language } = useContentTags();
  const components = useMemo(() => chatComponents(example, false), [example]);
  return (
    <aside id="exemplo" aria-label={t.example.label} className={styles.callout}>
      <div className={styles.label}>
        <Icon name="book" />
        {t.example.label}
      </div>
      <div className={styles.text}>
        <Markdown highlight components={components} contentLanguage={language(example)}>{example}</Markdown>
      </div>
    </aside>
  );
}
