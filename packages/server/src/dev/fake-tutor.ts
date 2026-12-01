import { pickNextLesson } from "@tino/core";
import type { TutorPort, VaultPort } from "@tino/core";

const DEMO_REPLY = [
  "Modo de teste. Esta resposta mostra os blocos ricos do chat.",
  "| Termo | Significado |\n| --- | --- |\n| Função pura | Mesma entrada, mesma saída |\n| Efeito | Algo além do valor devolvido |",
  "> Ideia-chave: separe o que calcula do que age no mundo.",
  "```mermaid\ngraph LR; A-->B\n```",
  '```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40" width="240"><rect width="120" height="40" rx="6" fill="#131417"/><circle cx="20" cy="20" r="8" fill="#5e6ad2"/><text x="38" y="25" font-size="12" fill="#e6e6e6">Exemplo</text></svg>\n```',
].join("\n\n");

/** Orientador de mentira para desenvolver e testar sem gastar a assinatura. `delayMs` espaça os eventos para ver o stream. */
export function createFakeTutor(deps: { vault: VaultPort; delayMs: number }): TutorPort {
  const { vault, delayMs } = deps;
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  return {
    async *chat() {
      yield { type: "status", text: "Modo de teste: escrevendo." };
      for (const text of ["Vou olhar a aula. ", "Depois busco nas suas notas. ", "Então respondo."]) {
        await pause();
        yield { type: "thinking", text };
      }
      yield { type: "step_start", id: "fake-1", kind: "read", label: "Leu a aula", detail: "cursos/exemplo/01-primeira.md" };
      await pause();
      yield { type: "step_end", id: "fake-1", ok: true, ms: delayMs };
      yield { type: "step_start", id: "fake-2", kind: "search", label: "Buscou nas suas notas", detail: "funções puras" };
      await pause();
      yield { type: "step_end", id: "fake-2", ok: true, ms: delayMs };
      yield { type: "action", action: { verb: "changed", target: "session", label: "Ação de exemplo (modo de teste)" } };
      for (let i = 0; i < DEMO_REPLY.length; i += 24) {
        await pause();
        yield { type: "text_delta", text: DEMO_REPLY.slice(i, i + 24) };
      }
      yield { type: "text", text: DEMO_REPLY };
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
