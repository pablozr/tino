import type { Confidence } from "@tino/core";
import { confidenceSchema } from "@tino/core/calibration/calibration.schema.ts";
import { useEffect } from "react";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import styles from "./ConfidenceButtons.module.css";
import { assessmentMessages } from "./messages.ts";

/** Os botões que enviam a resposta: cada um já carrega a certeza. Atalhos Alt+1, Alt+2 e Alt+3. */
export function ConfidenceButtons({
  disabled = false,
  pending = false,
  onPick,
}: {
  disabled?: boolean;
  /** Enviando: os botões não respondem, mas guardam o foco para o caso de o envio falhar. */
  pending?: boolean;
  onPick: (confidence: Confidence) => void;
}) {
  const t = useMessages(assessmentMessages);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const confidence = event.altKey && event.code.startsWith("Digit") ? confidenceSchema.options[Number(event.code.slice(5)) - 1] : undefined;
      if (confidence === undefined) return;
      event.preventDefault();
      if (!disabled && !pending) onPick(confidence);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div role="group" aria-label={t.confidence.group} className={styles.group}>
      {confidenceSchema.options.map((confidence, index) => (
        <Button
          key={confidence}
          variant="outline"
          disabled={disabled}
          aria-disabled={pending}
          aria-keyshortcuts={`Alt+${index + 1}`}
          onClick={() => {
            if (!pending) onPick(confidence);
          }}
        >
          {t.confidence.labels[confidence]} <Kbd hidden>Alt {index + 1}</Kbd>
        </Button>
      ))}
    </div>
  );
}
