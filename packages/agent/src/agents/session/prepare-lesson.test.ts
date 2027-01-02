import { describe, expect, it } from "vitest";
import { agentMessages } from "../../messages.ts";
import { createFakeQuery } from "../../runtime/claude/fake-query.test-data.ts";
import { rawToolUse, resultMessage } from "../../runtime/claude/sdk-messages.test-data.ts";
import { createTestContext, sampleCourse, sampleDraft, sampleLesson } from "../../testing/tool-test-data.ts";
import { prepareLesson } from "./prepare-lesson.ts";

const draft = sampleDraft({ title: "Cache" });
const untitled = { ...draft, title: "" };

async function timeOut(script: Parameters<typeof createFakeQuery>[0], authorSources = false) {
  const { ctx, writes } = createTestContext({ seed: { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] }, queryFn: createFakeQuery(script).queryFn });
  const limits = { ...ctx.limits, author: { ...ctx.limits.author, timeoutMs: 50 }, sourcedAuthor: { ...ctx.limits.sourcedAuthor, timeoutMs: 50 }, sourceSignal: { ...ctx.limits.sourceSignal, timeoutMs: 50 } };
  const research: boolean[] = [];
  const result = await prepareLesson({ ...ctx, limits, authorSources, onApiKeySource: () => {} }, { courseId: "backend", lessonId: "02-cache", brief: "Cache", signal: new AbortController().signal, onResearch: (on) => research.push(on) });
  return { result, writes, research };
}

describe("prepareLesson no fim do prazo", () => {
  const failure = { ok: false, error: { kind: "timeout", message: agentMessages.pt.authorTimeout } };

  it("sem rascunho, diz que o tempo acabou e que nada foi gravado", async () => {
    expect(await timeOut([[{ hang: true }]])).toEqual({ result: failure, writes: [], research: [false] });
  });

  it("continua dizendo que foi o tempo quando a correção do rascunho também falha", async () => {
    const script = [[rawToolUse("StructuredOutput", untitled, "s1"), { hang: true as const }], [resultMessage({ subtype: "error_max_budget_usd" })]];
    expect(await timeOut(script)).toEqual({ result: failure, writes: [], research: [false] });
  });

  it("grava a aula quando o rascunho já estava pronto", async () => {
    const { result, writes } = await timeOut([[rawToolUse("StructuredOutput", draft, "s1"), { hang: true }]]);
    expect(result).toEqual({ ok: true, value: null });
    expect(writes).toEqual(["cursos/backend/02-cache.md"]);
  });

  it.each([
    { stage: "o sinal de fontes", before: [[{ hang: true as const }], [resultMessage({ subtype: "error_max_budget_usd" })]] },
    { stage: "a escrita com fontes", before: [[resultMessage({ structured: { muda: true } })], [{ hang: true as const }]] },
  ])("quando $stage passa do prazo e a escrita final falha por outro motivo, diz o motivo real", async ({ before }) => {
    const { result, writes } = await timeOut([...before, [resultMessage({ subtype: "error_max_budget_usd" })]], true);
    expect(result).toEqual({ ok: false, error: { kind: "limit", message: agentMessages.pt.errors.limit } });
    expect(writes).toEqual([]);
  });

  it("com fontes, a busca que passa do prazo cai para a aula sem fontes, e o progresso deixa de dizer que pesquisa", async () => {
    const { result, writes, research } = await timeOut([[resultMessage({ structured: { muda: true } })], [{ hang: true }], [resultMessage({ structured: draft })]], true);
    expect(result).toEqual({ ok: true, value: null });
    expect(research).toEqual([true, false]);
    expect(writes).toEqual(["cursos/backend/02-cache.md"]);
  });
});
