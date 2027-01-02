import { agentMessages } from "@tino/agent";
import { applyConceptMap, conceptMapTargets, pickNextLesson, toLocalDate } from "@tino/core";
import type { DirectionOption, DirectionSource, Lesson, TutorPort, VaultPort } from "@tino/core";

const DEMO_REPLY = [
  "Modo de teste. Esta resposta mostra os blocos ricos do chat.",
  "| Termo | Significado |\n| --- | --- |\n| Função pura | Mesma entrada, mesma saída |\n| Efeito | Algo além do valor devolvido |",
  "> Ideia-chave: separe o que calcula do que age no mundo.",
  "```mermaid\ngraph LR; A-->B\n```",
  '```svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40" width="240"><rect width="120" height="40" rx="6" fill="#131417"/><circle cx="20" cy="20" r="8" fill="#5e6ad2"/><text x="38" y="25" font-size="12" fill="#e6e6e6">Exemplo</text></svg>\n```',
].join("\n\n");

const demoLesson = (id: string, title: string): Lesson => ({
  id,
  title,
  summary: `aula de teste sobre ${title}`,
  objective: `Ver a aula "${title}" funcionando no app.`,
  minutes: 10,
  exercise: {
    kind: "decidir",
    prompt: "Qual opção está certa nesta aula de teste?",
    options: ["A primeira", "A segunda"],
    rubric: { expectedOption: 2, criteria: ["Escolhe a segunda opção"], explanation: "A segunda é a certa em toda aula de teste." },
  },
  check: { question: "Quem escreveu esta aula?", answer: "O modo de teste." },
  explanation: "Modo de teste. Nenhuma IA escreveu este texto.",
  example: "Um exemplo com `código`.",
});

const demoSource = (n: number, signal: DirectionSource["signal"], over: Partial<DirectionSource> = {}): DirectionSource => ({
  title: `Fonte de teste ${n}`,
  url: `https://example.org/teste-${n}`,
  publishedAt: "2026-06-01",
  signal,
  origin: `Origem de teste ${n}`,
  kind: "fact",
  claim: "Modo de teste: nenhuma página foi lida.",
  bias: null,
  ...over,
});

const demoDirection = (id: string, title: string, over: Partial<DirectionOption>): DirectionOption => ({
  id,
  stance: "later",
  title,
  whyNow: "Modo de teste: nenhuma pesquisa foi feita. Aqui entra o motivo de olhar para isto neste momento.",
  for: ["Aproveita o que você já faz no trabalho."],
  against: ["Ainda há poucas vagas que pedem isto pelo nome."],
  have: ["Experiência em revisar o trabalho de outras pessoas"],
  missing: ["Um jeito de dizer o que é um bom resultado"],
  experiment: {
    question: "Você gosta de decidir se um trabalho está bom?",
    task: "Escolha um trabalho real, escreva o que seria um bom resultado e revise três tentativas de um agente.",
    days: 10,
    goodSign: "Você aponta um problema que o agente não viu.",
    sessions: 5,
    deliverable: "Um parecer de uma página.",
  },
  wouldChange: "Uma queda clara nas vagas que pedem isto.",
  sources: [],
  ...over,
});

/** Orientador de mentira para desenvolver e testar sem gastar a assinatura. `delayMs` espaça os eventos para ver o stream. */
export function createFakeTutor(deps: { vault: VaultPort; serialize: <T>(task: () => Promise<T>) => Promise<T>; delayMs: number }): TutorPort {
  const { vault, serialize, delayMs } = deps;
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  return {
    async *chat({ signal }) {
      yield { type: "status", text: "Modo de teste: escrevendo." };
      for (const text of ["Vou olhar a aula. ", "Depois busco nas suas notas. ", "Então respondo."]) {
        await pause();
        if (signal.aborted) return;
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
        if (signal.aborted) return;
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
    async buildConceptMap({ course, lessons, signal }) {
      for (let i = 0; i < 40 && !signal.aborted; i++) await pause();
      if (signal.aborted) return { ok: false, error: { kind: "unknown", message: "Montagem interrompida." } };
      const targets = new Map(conceptMapTargets(course, lessons).map((t) => [t.id, t]));
      const outline: { id: string; concepts: { id: string; label: string; requires?: string[] }[] }[] = [];
      let previous: string | undefined;
      for (const item of course.outline) {
        const target = targets.get(item.id);
        if (target) {
          const own = target.mustInclude.length > 0;
          const concepts = (own ? target.mustInclude : [target.id]).map((id, i) => ({ id, label: own ? id.replaceAll("-", " ") : target.title, ...(i === 0 && previous ? { requires: [previous] } : {}) }));
          outline.push({ id: item.id, concepts });
          previous = concepts[0]!.id;
        } else previous = item.concepts?.[0]?.id;
      }
      const applied = applyConceptMap(course, lessons, { outline: outline.filter((o) => targets.has(o.id)) });
      return applied.ok ? applied : { ok: false, error: { kind: "invalid", message: applied.error.map((i) => i.message).join(" ") } };
    },
    // "[pesquisa]" no título da aula mostra o progresso de quem pesquisa na web.
    async prepareLesson({ courseId, lessonId, brief, signal, onResearch }) {
      const researching = brief.includes("[pesquisa]");
      onResearch?.(researching);
      for (let i = 0; i < (researching ? 80 : 20) && !signal.aborted; i++) await pause();
      if (signal.aborted) return { ok: false, error: { kind: "unknown", message: "Preparo interrompido." } };
      await serialize(async () => {
        if (!(await vault.readLesson({ courseId, lessonId })).ok) await vault.writeLesson(courseId, demoLesson(lessonId, brief));
      });
      return { ok: true, value: null };
    },
    async createCourse({ courseId, signal }) {
      for (let i = 0; i < 20 && !signal.aborted; i++) await pause();
      if (signal.aborted) return { ok: false, error: { kind: "unknown", message: "Criação interrompida." } };
      await serialize(async () => {
        if ((await vault.readCourse(courseId)).ok) return;
        const outline = ["O que é um bom resultado", "Revisar uma tentativa", "Escrever o parecer"].map((title, i) => ({ id: `0${i + 1}-teste`, title }));
        await vault.writeCourse({ id: courseId, title: "Avaliar o trabalho de agentes", goal: "Decidir se um trabalho está bom.", description: "Modo de teste.", createdAt: toLocalDate(new Date()), outline });
      });
      return { ok: true, value: null };
    },
    // "[erro]" no que a pessoa faz mostra a falha; o rumo anterior produz a revisão em que nada muda.
    async researchDirection({ brief, previous, signal }) {
      for (let i = 0; i < 40 && !signal.aborted; i++) await pause();
      if (signal.aborted) return { ok: false, error: { kind: "unknown", message: "Pesquisa interrompida." } };
      if (brief.work.includes("[erro]")) return { ok: false, error: { kind: "network", message: agentMessages.pt.errors.network } };
      return {
        ok: true,
        value: {
          directions: [
            demoDirection("avaliar-agentes", "Avaliar o trabalho de agentes", { stance: "now", sources: [demoSource(1, "use"), demoSource(2, "demand", { publishedAt: null }), demoSource(3, "context", { kind: "opinion", bias: "Vende consultoria no assunto." })] }),
            demoDirection("arquitetura-de-dados", "Arquitetura de dados", { sources: [demoSource(4, "use"), demoSource(5, "context")] }),
            demoDirection("moda-do-mes", "Ferramenta da moda", { sources: [demoSource(6, "context", { kind: "opinion" }), demoSource(7, "context", { publishedAt: null })] }),
          ],
          ignore: [{ title: "Trocar de linguagem agora", why: "Nada indica que isso pese mais do que o que você já sabe.", url: "https://example.org/teste-8" }],
          changes: previous ? [{ ...demoSource(9, "context"), effect: "none" }] : [],
        },
      };
    },
    status: () => ({ apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null }),
    close: async () => {},
  };
}
