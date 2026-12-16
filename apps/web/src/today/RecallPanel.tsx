import { useCallback, useState } from "react";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { takeFocus } from "../ui/focus.ts";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import { todayMessages } from "./messages.ts";
import styles from "./RecallPanel.module.css";

export function RecallPanel({ question, answer, onNext }: { question: string; answer: string; onNext: () => void }) {
  const text = todayMessages[useLanguage()];
  const [revealed, setRevealed] = useState(false);
  const reveal = useCallback((event: KeyboardEvent) => {
    event.preventDefault();
    setRevealed(true);
  }, []);
  useHotkey([" "], reveal);

  return (
    <section aria-label={text.recallLabel} className={styles.panel}>
      <p className={styles.question} lang={contentLang(question, answer)}>{question}</p>
      {revealed ? (
        <>
          <p ref={takeFocus} tabIndex={-1} className={styles.answer} lang={contentLang(answer, question)}>{answer}</p>
          <div>
            <Button variant="outline" onClick={onNext}>
              {text.next}
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button variant="outline" aria-keyshortcuts="Space" onClick={() => setRevealed(true)}>
            {text.showAnswer} <Kbd hidden>{text.space}</Kbd>
          </Button>
        </div>
      )}
    </section>
  );
}
