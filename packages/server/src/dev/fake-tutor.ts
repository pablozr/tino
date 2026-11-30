import { pickNextLesson } from "@tino/core";
import type { TutorPort, VaultPort } from "@tino/core";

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

      return { ok: true, value: { rationale: "Sessão de teste: próxima aula.", items: [{ kind: "lesson", lessonRef: next.ref }] } };
    },
    status: () => ({ apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null }),
    close: async () => {},
  };
}
