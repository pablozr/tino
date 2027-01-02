import type { Check } from "@tino/core";
import { useState } from "react";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { keepDraft, readDraft } from "../tutor/draftStore.ts";
import { CodeText } from "../ui/CodeText.tsx";
import { takeFocus } from "../ui/focus.ts";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./CheckBlock.module.css";
import { lessonMessages } from "./messages.ts";

/** O aluno tenta lembrar antes de ver a resposta. Nada é enviado nem gravado no cofre: o rascunho fica neste navegador. */
export function CheckBlock({ courseId, lessonId, check }: { courseId: string; lessonId: string; check: Check }) {
  const t = useMessages(lessonMessages);
  const draftKey = `check:${courseId}/${lessonId}`;
  const [attempt, setAttempt] = useState(() => readDraft(draftKey));
  const [revealed, setRevealed] = useState(false);
  const [self, setSelf] = useState<keyof typeof t.check.self>();
  const blank = attempt.trim() === "";
  return (
    <section id="checagem" aria-label={t.check.label} className={styles.block}>
      <div className={styles.label}>
        <Icon name="recall" />
        <span>{t.check.label}</span>
      </div>
      <p className={styles.question}><CodeText>{check.question}</CodeText></p>
      {revealed && blank ? null : (
        <label className={styles.attempt}>
          <span className={styles.label}>{t.check.attempt}</span>
          <textarea
            className={styles.textarea}
            rows={3}
            value={attempt}
            readOnly={revealed}
            onChange={(event) => {
              setAttempt(event.target.value);
              keepDraft(draftKey, event.target.value);
            }}
          />
        </label>
      )}
      {revealed ? (
        <>
          <div ref={takeFocus} tabIndex={-1} className={styles.answer}>
            <Markdown highlight>{check.answer}</Markdown>
          </div>
          <div role="group" aria-label={t.check.selfLabel} className={styles.actions}>
            <span className={styles.label}>{t.check.selfLabel}</span>
            {(["right", "partial", "wrong"] as const).map((value) => (
              <Button key={value} variant="outline" aria-pressed={self === value} onClick={() => setSelf(value)}>
                {t.check.self[value]}
              </Button>
            ))}
          </div>
          <p role="status" className={styles.hint}>
            {self === "partial" || self === "wrong" ? t.check.reread : null}
          </p>
        </>
      ) : (
        <div className={styles.actions}>
          <Button variant="outline" disabled={blank} onClick={() => setRevealed(true)}>
            {t.check.compare}
          </Button>
          <Button onClick={() => setRevealed(true)}>{t.check.dontKnow}</Button>
        </div>
      )}
    </section>
  );
}
