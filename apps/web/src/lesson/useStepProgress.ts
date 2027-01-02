import { useQueryClient } from "@tanstack/react-query";
import type { LessonRef, LessonResponse, LessonStep } from "@tino/core";
import { answerStepResponseSchema } from "@tino/core/api/response.schema.ts";
import { answeredField, askedIn } from "@tino/core/lesson/step-answers.schema.ts";
import { useEffect, useRef, useState } from "react";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";
import { scrollToAnchor } from "../ui/motion.ts";
import { advance, mergeProgress, readProgress, saveProgress, storageKey } from "./step-progress.ts";

type StepAnswers = Parameters<typeof advance>[1];
type StepMove = Parameters<typeof advance>[2];

/**
 * Progresso nos passos. O clique vale na hora, com uma cópia neste navegador, e segue para o cofre em segundo plano.
 * O que não chegou lá é enviado no próximo lance ou ao reabrir a aula; é assim também que entra o que já estava só no navegador.
 */
export function useStepProgress(ref: LessonRef, lesson: LessonResponse | undefined) {
  const client = useQueryClient();
  const [saved, setSavedState] = useState(() => readProgress(ref));
  // O envio roda fora do render e precisa da cópia mais nova.
  const mine = useRef(saved);
  const sending = useRef(false);
  const setSaved = (progress: typeof saved) => {
    mine.current = progress;
    setSavedState(progress);
  };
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
      setSaved(unsaved.current ? { ...stored, ...mine.current } : { ...mine.current, ...stored });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, courseId, lessonId]);

  async function send() {
    if (sending.current) return;
    sending.current = true;
    const queryKey = [...queryKeys.lesson, courseId, lessonId];
    try {
      for (;;) {
        const data = client.getQueryData<LessonResponse>(queryKey);
        const first = data && mergeProgress(data.lesson.steps ?? [], mine.current, data.stepAnswers).pending[0];
        if (!first) return;
        const { step, move } = first;
        const answers = await postForJson(`/api/courses/${courseId}/lessons/${lessonId}/steps`, { stepId: step.id, asked: askedIn(step), move }, answerStepResponseSchema);
        // Sem a resposta de volta, insistir seria um laço.
        if (answers[answeredField[move.kind]] === undefined) return;
        client.setQueryData<LessonResponse>(queryKey, (current) => current && { ...current, stepAnswers: { ...current.stepAnswers, [step.id]: answers } });
      }
    } catch {
      // A cópia deste navegador continua valendo; o envio volta a ser tentado depois.
    } finally {
      sending.current = false;
    }
  }

  const loaded = lesson !== undefined;
  useEffect(() => {
    if (loaded) void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma tentativa ao abrir; as outras vêm dos lances
  }, [loaded]);

  const steps = lesson?.lesson.steps ?? [];
  const progress = mergeProgress(steps, saved, lesson?.stepAnswers).progress;

  /** `next` é a âncora do que aparece por causa do lance. */
  function move(step: LessonStep, answers: StepAnswers, action: StepMove, next: string) {
    // Outra aba pode ter respondido depois da última leitura: vale o que está guardado, e o lance entra por cima.
    const stored = readProgress(ref);
    const latest = unsaved.current ? { ...stored, ...mine.current } : { ...mine.current, ...stored };
    const known = { ...answers, ...mergeProgress([step], latest, lesson?.stepAnswers).progress[step.id] };
    const after = advance(step, known, action);
    focusNext.current = action.kind === "continue" ? { anchor: next } : { anchor: next, block: "nearest" };
    if (after === known) {
      setSaved(latest);
      return;
    }
    const updated = { ...latest, [step.id]: { ...after, asked: askedIn(step) } };
    unsaved.current = !saveProgress(ref, updated);
    setSaved(updated);
    void send();
  }

  return { progress, move };
}
