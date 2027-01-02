import { describe, expect, it, vi } from "vitest";
import { createTestContext, sampleCards, sampleCourse, sampleDraft, sampleLesson } from "../testing/tool-test-data.ts";
import { fixLessonTool } from "./fix-lesson.tool.ts";

const ref = { courseId: "backend", lessonId: "01-filas" };
const full = () => sampleLesson({ steps: sampleDraft().steps!, cards: structuredClone(sampleCards) });

type Edit = { field: string; before: string; after: string };

function setup(lesson = full()) {
  const test = createTestContext({ seed: { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson }] } });
  const accept = (...edits: Edit[]) => fixLessonTool.call({ ...ref, edits, accepted: true }, test.ctx);
  const preview = (...edits: Edit[]) => fixLessonTool.call({ ...ref, edits, accepted: false }, test.ctx);
  // Como no chat: outra mensagem do aluno zera o limite de chamadas por ferramenta.
  const nextMessage = () => {
    test.ctx.counters.clear();
    test.ctx.lessonPreviews!.turn++;
  };
  /** O caminho do aluno: prévia, outra mensagem, aceite. */
  const fix = async (...edits: Edit[]) => {
    const shown = await preview(...edits);
    if (!shown.ok) return shown;
    nextMessage();
    return accept(...edits);
  };
  const saved = async () => {
    const read = await test.ctx.vault.readLesson(ref);
    if (!read.ok) throw new Error(read.error.message);
    return read.value;
  };
  return { ...test, fix, accept, preview, nextMessage, saved };
}

describe("fix_lesson", () => {
  const swap = { field: "example", before: "Um exemplo", after: "Outro caso" };

  it("não grava sem prévia, nem com a prévia feita na mesma mensagem", async () => {
    const { accept, preview, nextMessage, writes } = setup();
    expect(await accept(swap)).toMatchObject({ ok: false, code: "precondition_failed", text: expect.stringContaining("accepted false") });
    await preview(swap);
    expect(await accept(swap)).toMatchObject({ ok: false, code: "precondition_failed", text: expect.stringContaining("ainda não viu") });
    expect(writes).toEqual([]);
    nextMessage();
    await preview(swap);
    expect((await accept(swap)).ok).toBe(true);
    expect(writes).toHaveLength(1);
  });

  it("não grava troca diferente da prévia, nem em aula alterada depois dela", async () => {
    const { ctx, accept, preview, nextMessage, writes } = setup();
    await preview(swap);
    nextMessage();
    expect(await accept({ ...swap, after: "Terceiro caso" })).toMatchObject({ ok: false, code: "precondition_failed" });
    await ctx.vault.writeLesson("backend", { ...full(), summary: "mudado à mão" });
    writes.length = 0;
    expect(await accept(swap)).toMatchObject({ ok: false, code: "precondition_failed" });
    expect(writes).toEqual([]);
  });

  it("sem conversa com o aluno não grava", async () => {
    const { ctx, accept, preview, writes } = setup();
    delete ctx.lessonPreviews;
    expect((await preview(swap)).ok).toBe(true);
    expect(await accept(swap)).toMatchObject({ ok: false, code: "precondition_failed", text: expect.stringContaining("não tem conversa") });
    expect(writes).toEqual([]);
  });

  it("troca só os trechos citados, grava uma vez e avisa a tela", async () => {
    const { fix, saved, writes, events } = setup();
    const out = await fix(
      { field: "steps[0].text", before: "entrega de novo", after: "pode entregar de novo" },
      { field: "cards[1].variant.rubric.explanation", before: "não viu o aviso", after: "não recebeu o aviso" },
    );
    expect(out.ok).toBe(true);
    const expected = full();
    expected.steps![0]!.text = "Sem aviso, a fila pode entregar de novo.";
    expected.cards![1]!.variant!.rubric.explanation = "A fila não recebeu o aviso.";
    expect(await saved()).toEqual(expected);
    expect(writes).toEqual(["cursos/backend/01-filas.md"]);
    expect(events).toEqual([{ type: "action", action: { verb: "changed", target: "lesson", label: "Filas e idempotência", link: { screen: "lesson", ...ref } } }]);
  });

  it("desfaz com before e after invertidos", async () => {
    const { fix, saved } = setup();
    await fix({ field: "example", before: "Um exemplo", after: "Outro caso" });
    expect((await saved()).example).toBe("Outro caso com `código`.");
    expect((await fix({ field: "example", before: "Outro caso", after: "Um exemplo" })).ok).toBe(true);
    expect(await saved()).toEqual(full());
  });

  it("grava $ e $& como texto comum", async () => {
    const { fix, saved } = setup();
    await fix({ field: "example", before: "exemplo", after: "custo de $& e $1" });
    expect((await saved()).example).toBe("Um custo de $& e $1 com `código`.");
  });

  it.each([
    ["o trecho antigo", "De novo, cerca de 27%.", true],
    ["só o número antigo, com outras palavras", "Fica perto de 27%, então.", true],
    ["outro número que contém o antigo", "São 127% e 27,5%.", false],
  ])("aponta onde o erro continua: %s", async (_name, example, points) => {
    const { fix, preview } = setup(sampleLesson({ explanation: "São cerca de 27% em 100.", example }));
    const edit = { field: "explanation", before: "cerca de 27% em 100", after: "cerca de 87% em 100" };
    for (const out of [await preview(edit), await fix(edit)]) {
      expect(out).toMatchObject({ ok: true });
      expect(out.ok && out.text.includes(`example: "${example}"`)).toBe(points);
    }
  });

  it("sem o aceite confere a troca e aponta gabaritos repetidos, mas não grava", async () => {
    const lesson = full();
    lesson.cards![1]!.rubric.explanation = "Fica perto de 27%.";
    const { preview, saved, writes, events } = setup({ ...lesson, example: "São 27%." });
    const out = await preview({ field: "example", before: "São 27%", after: "São 87%" });
    expect(out).toMatchObject({ ok: true, text: expect.stringContaining('cards[1].rubric.explanation: "Fica perto de 27%."') });
    expect(await preview({ field: "example", before: "ausente", after: "x" })).toMatchObject({ ok: false, code: "invalid_input" });
    expect(writes).toEqual([]);
    expect(events).toEqual([]);
    expect((await saved()).example).toBe("São 27%.");
  });

  it("muda a opção certa do gabarito e diz que notas e agenda ficam", async () => {
    const { fix, saved } = setup(sampleLesson());
    const out = await fix({ field: "exercise.rubric.expectedOption", before: "2", after: "3" });
    expect((await saved()).exercise.rubric.expectedOption).toBe(3);
    expect(out).toMatchObject({ ok: true, text: expect.stringContaining("Notas já dadas e datas de revisão ficam como estão") });
  });

  it.each([
    ["trecho ausente", { field: "example", before: "não existe aqui", after: "x" }, "não está em example"],
    ["trecho de outro campo", { field: "example", before: "Texto da explicação", after: "x" }, "está em explanation"],
    ["trecho repetido", { field: "explanation", before: "e", after: "x" }, "cite um trecho maior"],
    ["troca por igual", { field: "example", before: "exemplo", after: "exemplo" }, "igual a before"],
    ["id de cartão", { field: "cards[0].id", before: "idempotencia", after: "outro" }, "não pode ser corrigido"],
    ["id de confusão", { field: "cards[0].rubric.misconceptions[0].id", before: "hora-como-chave", after: "outro" }, "não pode ser corrigido"],
    ["tipo do cartão", { field: "cards[1].kind", before: "texto", after: "selecao" }, "não pode ser corrigido"],
    ["id da aula", { field: "id", before: "01-filas", after: "09-filas" }, "não pode ser corrigido"],
    ["marca de opção certa", { field: "steps[0].check.options[0].correct", before: "true", after: "false" }, "não pode ser corrigido"],
    ["índice que não existe", { field: "cards[9].prompt", before: "a", after: "b" }, "não existe nesta aula"],
    ["número pela metade", { field: "exercise.rubric.expectedOption", before: "2", after: "a terceira" }, "é um número"],
  ])("recusa %s sem gravar", async (_name, edit, message) => {
    const { fix, saved, writes, events } = setup();
    const out = await fix({ field: "steps[0].title", before: "O aviso", after: "O ack" }, edit);
    expect(out).toMatchObject({ ok: false, code: "invalid_input" });
    expect(JSON.stringify(out)).toContain(message);
    expect(writes).toEqual([]);
    expect(events).toEqual([]);
    expect(await saved()).toEqual(full());
  });

  it.each([
    ["opção certa fora da lista", { field: "exercise.rubric.expectedOption", before: "2", after: "9" }],
    ["opção certa marcada como confusão", { field: "cards[0].rubric.expectedOption", before: "2", after: "1" }],
    ["título que quebra o arquivo", { field: "explanation", before: "Detalhe.", after: "Detalhe.\n\n## Exemplo\n\nOutro." }],
  ])("não grava quando a aula fica inválida: %s", async (_name, edit) => {
    const { accept, saved, writes } = setup();
    expect(await accept(edit)).toMatchObject({ ok: false, code: "invalid_input" });
    expect(writes).toEqual([]);
    expect(await saved()).toEqual(full());
  });

  it("aula ausente ou ilegível não é gravada", async () => {
    const { ctx, fix, writes } = setup();
    vi.spyOn(ctx.vault, "readLesson").mockResolvedValue({ ok: false, error: { message: "YAML inválido" } });
    expect(await fix({ field: "example", before: "Um", after: "Dois" })).toMatchObject({ ok: false, code: "not_found" });
    expect(writes).toEqual([]);
  });

  it("relê dentro da fila: edição feita à mão enquanto esperava não se perde", async () => {
    const { ctx, fix, saved } = setup();
    ctx.serialize = async (task) => {
      await ctx.vault.writeLesson("backend", { ...full(), summary: "mudado à mão" });
      return task();
    };
    await fix({ field: "example", before: "Um exemplo", after: "Outro caso" });
    expect(await saved()).toMatchObject({ summary: "mudado à mão", example: "Outro caso com `código`." });
  });
});
