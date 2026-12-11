import type { Confidence } from "@tino/core";
import { CONFIDENCE_LABEL, confidenceSchema } from "@tino/core/calibration/calibration.schema.ts";
import { useEffect } from "react";
import { Button } from "../ui/Button.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import styles from "./ConfidenceButtons.module.css";

/** Os botões que enviam a resposta: cada um já carrega a certeza. Atalhos Alt+1, Alt+2 e Alt+3. */
export function ConfidenceButtons({ disabled, onPick }: { disabled: boolean; onPick: (confidence: Confidence) => void }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const confidence = event.altKey && event.code.startsWith("Digit") ? confidenceSchema.options[Number(event.code.slice(5)) - 1] : undefined;
      if (confidence === undefined) return;
      event.preventDefault();
      if (!disabled) onPick(confidence);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div role="group" aria-label="Quanta certeza você tem?" className={styles.group}>
      {confidenceSchema.options.map((confidence, index) => (
        <Button key={confidence} variant="outline" disabled={disabled} aria-keyshortcuts={`Alt+${index + 1}`} onClick={() => onPick(confidence)}>
          {CONFIDENCE_LABEL[confidence]} <Kbd hidden>Alt {index + 1}</Kbd>
        </Button>
      ))}
    </div>
  );
}
