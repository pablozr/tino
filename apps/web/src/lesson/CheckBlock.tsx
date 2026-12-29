import type { Check } from "@tino/core";
import { useState } from "react";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { takeFocus } from "../ui/focus.ts";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./CheckBlock.module.css";
import { lessonMessages } from "./messages.ts";

export function CheckBlock({ check }: { check: Check }) {
  const t = useMessages(lessonMessages);
  const { language, lang } = useContentTags();
  const [revealed, setRevealed] = useState(false);
  return (
    <section id="checagem" aria-label={t.check.label} className={styles.block}>
      <div className={styles.label}>
        <Icon name="recall" />
        <span>{t.check.label}</span>
      </div>
      <p className={styles.question} lang={lang(check.question)}>{check.question}</p>
      {revealed ? (
        <div ref={takeFocus} tabIndex={-1} className={styles.answer}>
          <Markdown highlight contentLanguage={language(check.answer)}>{check.answer}</Markdown>
        </div>
      ) : (
        <div>
          <Button variant="outline" onClick={() => setRevealed(true)}>
            {t.check.show}
          </Button>
        </div>
      )}
    </section>
  );
}
