import type { Check } from "@tino/core";
import { useState } from "react";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import styles from "./CheckBlock.module.css";

export function CheckBlock({ check }: { check: Check }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <section id="checagem" aria-label="Checagem" className={styles.block}>
      <div className={styles.label}>
        <Icon name="recall" />
        <span>Checagem</span>
      </div>
      <p className={styles.question}>{check.question}</p>
      {revealed ? (
        <div className={styles.answer}>
          <Markdown highlight>{check.answer}</Markdown>
        </div>
      ) : (
        <div>
          <Button variant="outline" onClick={() => setRevealed(true)}>
            Mostrar resposta
          </Button>
        </div>
      )}
    </section>
  );
}
