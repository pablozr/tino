import { pickNextLesson, pickRecallSource } from "@tino/core";
import type { SessionDraft, TutorPort, VaultPort } from "@tino/core";

/** Orientador de mentira para desenvolver e testar sem gastar a assinatura. */
export function createFakeTutor(deps: { vault: VaultPort }): TutorPort {
  const { vault } = deps;
  return {
    async *chat() {
      yield { type: "status", text: "Modo de teste: escrevendo." };
      for (const text of ["Modo ", "de ", "teste."]) yield { type: "text", text };
      yield { type: "action", action: { verb: "changed", target: "session", label: "Ação de exemplo (modo de teste)" } };
    },
    async generateSession() {
      const [{ courses }, progress, plan] = await Promise.all([vault.listCourses(), vault.readProgress(), vault.readPlan()]);
      const next = pickNextLesson(courses, progress, plan?.currentCourse);
      if (!next) return { ok: false, error: { kind: "invalid", message: "Nenhuma aula pendente." } };

      const items: SessionDraft["items"] = [];
      const recallRef = pickRecallSource(progress);
      const recall = recallRef ? await vault.readLesson(recallRef) : null;
      if (recallRef && recall?.ok && recall.value.check) {
        items.push({ kind: "recall", lessonRef: recallRef, question: recall.value.check.question, answer: recall.value.check.answer });
      }
      items.push({ kind: "lesson", lessonRef: next.ref });
      return { ok: true, value: { rationale: "Sessão de teste: revisão e próxima aula.", items } };
    },
    status: () => ({ apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null }),
    close: async () => {},
  };
}
