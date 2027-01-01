import type { LessonRef, LessonStep } from "@tino/core";
import { useEffect, useRef, useState } from "react";
import { scrollToAnchor } from "../ui/motion.ts";
import { advance, askedIn, currentProgress, readProgress, saveProgress, storageKey } from "./step-progress.ts";

type StepAnswers = Parameters<typeof advance>[1];
type StepMove = Parameters<typeof advance>[2];

/** Progresso nos passos, guardado neste navegador e comum às abas. Ao voltar à aula, a tela retoma do que foi respondido. */
export function useStepProgress(ref: LessonRef) {
  const [saved, setSaved] = useState(() => readProgress(ref));
  // Só um lance do aluno move o foco; abrir a aula no meio não tira ninguém do topo.
  const focusNext = useRef<{ anchor: string; block?: "nearest" } | null>(null);

  // Se a última gravação falhou, o que está guardado é mais velho que a tela.
  const unsaved = useRef(false);

  useEffect(() => {
    if (!focusNext.current) return;
    const { anchor, block } = focusNext.current;
    focusNext.current = null;
    scrollToAnchor(anchor, block);
  }, [saved]);

  const key = storageKey(ref);
  const { courseId, lessonId } = ref;
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      const stored = readProgress({ courseId, lessonId });
      setSaved((mine) => (unsaved.current ? { ...stored, ...mine } : { ...mine, ...stored }));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, courseId, lessonId]);

  /** `next` é a âncora do que aparece por causa do lance. */
  function move(step: LessonStep, answers: StepAnswers, action: StepMove, next: string) {
    // Outra aba pode ter respondido depois da última leitura: vale o que está guardado, e o lance entra por cima.
    const stored = readProgress(ref);
    const latest = unsaved.current ? { ...stored, ...saved } : { ...saved, ...stored };
    const known = { ...answers, ...currentProgress([step], latest)[step.id] };
    const after = advance(step, known, action);
    focusNext.current = action.kind === "continue" ? { anchor: next } : { anchor: next, block: "nearest" };
    if (after === known) {
      setSaved(latest);
      return;
    }
    const progress = { ...latest, [step.id]: { ...after, asked: askedIn(step) } };
    unsaved.current = !saveProgress(ref, progress);
    setSaved(progress);
  }

  return { saved, move };
}
