import { type Assessment, type LessonStep, askedIn, formatLessonMarkdown, lessonSchema, stepCheckSchema } from "@tino/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { sampleSteps } from "../../../../core/src/lesson/lesson.test-data.ts";
import { createFakeQuery } from "../../runtime/claude/fake-query.test-data.ts";
import { initMessage, rawToolUse, resultMessage, toolResultMessage } from "../../runtime/claude/sdk-messages.test-data.ts";
import { createTestContext, sampleCards, sampleCourse, sampleDraft, sampleLesson } from "../../testing/tool-test-data.ts";
import { authorCourseTool } from "../../tools/author-course.tool.ts";
import { authorConceptMap } from "./run-authoring.ts";
import { authorLessonTool } from "../../tools/author-lesson.tool.ts";
import { courseDraftSchema, lengthGiveaways, lessonDraftSchema } from "./author-schemas.ts";
import { UNPARSED_LESSON } from "./unparsed-lesson.test-data.ts";
import { buildLesson } from "./persist.ts";

const lessonDraft = sampleDraft({ title: "Cache" });
const courseDraft = { title: "Sistemas", goal: "Entender sistemas", description: "Curso.", outline: [{ id: "01-a", title: "A", concepts: [{ id: "a", label: "A" }] }, { id: "02-b", title: "B", concepts: [{ id: "b", label: "B", requires: ["a"] }] }, { id: "03-c", title: "C", concepts: [{ id: "c", label: "C" }] }] };
const seed = { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] };
const assessment: Assessment = {
  id: "backend/01-filas#exercise@2026-11-29T12:00:00.000Z",
  item: { target: "exercise", courseId: "backend", lessonId: "01-filas" },
  answer: { option: 2, text: "" },
  answeredAt: "2026-11-29T12:00:00.000Z",
  elapsedMs: null,
  status: "corrigida",
  score: 90,
  option: { chosen: 2, expected: 2, correct: true },
  criteria: [],
  gradedBy: { by: "core" },
  gradedAt: "2026-11-29T12:00:00.000Z",
};
const lessonInput = { courseId: "backend", lessonId: "02-cache", brief: "foco em invalidação" };

const LONG = "Nova entrega, porque não veio o aviso";
/** Uma pergunta por item, duas por passo: `true` deixa a certa bem mais longa que as outras; `false`, uma errada. */
function unevenDraft(longer: boolean[]) {
  const [step] = lessonDraft.steps;
  const question = (certain: boolean | undefined) => ({
    ...step!.check,
    options: step!.check.options.map((option) => (certain !== undefined && option === step!.check.options.find((o) => o.correct === certain) ? { ...option, text: LONG } : option)),
  });
  const steps = Array.from({ length: Math.ceil(longer.length / 2) }, (_, i) => ({ ...step!, id: `passo-${i}`, check: question(longer[i * 2]), secondCase: question(longer[i * 2 + 1]) }));
  return { ...lessonDraft, steps };
}

describe("schemas de rascunho", () => {
  it("aceitam um rascunho completo e viram JSON schema", () => {
    expect(lessonDraftSchema.safeParse(lessonDraft).success).toBe(true);
    expect(courseDraftSchema.safeParse(courseDraft).success).toBe(true);
    expect(courseDraftSchema.safeParse({ ...courseDraft, outline: courseDraft.outline.slice(0, 2) }).success).toBe(false);
    expect(courseDraftSchema.safeParse({ ...courseDraft, outline: [courseDraft.outline[0], courseDraft.outline[0], courseDraft.outline[1]] }).success).toBe(false);
  });

  it("recusa item do plano sem conceitos e requires para conceito declarado depois", () => {
    const [first, second, third] = courseDraft.outline;
    const { concepts: _concepts, ...semConceitos } = first!;
    expect(courseDraftSchema.safeParse({ ...courseDraft, outline: [semConceitos, second, third] }).success).toBe(false);
    const paraFrente = { ...first!, concepts: [{ id: "a", label: "A", requires: ["b"] }] };
    expect(courseDraftSchema.safeParse({ ...courseDraft, outline: [paraFrente, second, third] }).success).toBe(false);
  });

  it("exigem de 3 a 5 cartões de revisão", () => {
    const { cards: _cards, ...semCartoes } = lessonDraft;
    expect(lessonDraftSchema.safeParse(semCartoes).success).toBe(false);
    expect(lessonDraftSchema.safeParse({ ...lessonDraft, cards: lessonDraft.cards.slice(0, 2) }).success).toBe(false);
  });

  it("omite o tipo do cartão no esquema enviado ao modelo", () => {
    const schema = z.toJSONSchema(lessonDraftSchema, { target: "draft-7" });
    expect(schema.properties?.cards).toMatchObject({ items: { properties: { id: {}, prompt: {}, rubric: {} } } });
    expect(schema.properties?.cards).not.toMatchObject({ items: { properties: { kind: {} } } });
  });

  it.each([
    { name: "aula simples", body: lessonDraft, cards: sampleCards },
    {
      name: "aula com lista e código",
      body: { ...lessonDraft, explanation: "### Entrega segura\n\n- Receba o evento.\n- Grave o id.", example: "```ts\nconst id = evento.id;\n```" },
      cards: [...sampleCards, { ...sampleCards[0]!, id: "chave" }, { ...sampleCards[1]!, id: "garantia" }],
    },
  ])("preserva a aula formatada ao reconstruir os tipos dos cartões ($name)", ({ body, cards }) => {
    const id = "02-cache";
    const draft = lessonDraftSchema.parse({ ...body, cards: cards.map(({ kind: _kind, ...card }) => card) });
    const lesson = buildLesson(id, [], draft);
    expect(lesson.ok && formatLessonMarkdown(lesson.value)).toEqual(formatLessonMarkdown(lessonSchema.parse({ id, ...body, cards })));
  });
});

describe("regras da aula forte", () => {
  const problems = (draft: unknown) => lessonDraftSchema.safeParse(draft).error?.issues.map((issue) => issue.message).join("\n") ?? "";
  const [step] = lessonDraft.steps;

  it("exige passos, no máximo 2 conceitos e o porquê em exercício de escolha", () => {
    const { steps: _steps, ...noSteps } = lessonDraft;
    expect(lessonDraftSchema.safeParse(noSteps).success).toBe(false);
    expect(lessonDraftSchema.safeParse({ ...lessonDraft, concepts: ["a", "b", "c"] }).success).toBe(false);
    const { answerLabel: _label, ...exercise } = lessonDraft.exercise;
    expect(problems({ ...lessonDraft, exercise })).toContain("answerLabel");
  });

  it("exige explicação e segundo caso em todo cartão", () => {
    const [first, ...others] = lessonDraft.cards;
    const { variant: _variant, ...noVariant } = first!;
    expect(lessonDraftSchema.safeParse({ ...lessonDraft, cards: [noVariant, ...others] }).success).toBe(false);
    const { explanation: _explanation, ...rubric } = first!.rubric;
    expect(lessonDraftSchema.safeParse({ ...lessonDraft, cards: [{ ...first!, rubric }, ...others] }).success).toBe(false);
  });

  it("exige nomear o erro de cada opção errada no exercício, no cartão e no segundo caso dele", () => {
    const unnamed = <T extends { misconceptions?: unknown }>({ misconceptions: _named, ...rubric }: T) => rubric;
    const [first, ...others] = lessonDraft.cards;
    const paths = (draft: unknown) => lessonDraftSchema.safeParse(draft).error?.issues.map((issue) => issue.path.join("."));
    expect(paths({ ...lessonDraft, exercise: { ...lessonDraft.exercise, rubric: unnamed(lessonDraft.exercise.rubric) } })).toEqual(["exercise.rubric.misconceptions"]);
    expect(paths({ ...lessonDraft, cards: [{ ...first!, rubric: unnamed(first!.rubric) }, ...others] })).toEqual(["cards.0.rubric.misconceptions"]);
    const variant = { ...first!.variant, rubric: unnamed(first!.variant.rubric) };
    expect(paths({ ...lessonDraft, cards: [{ ...first!, variant }, ...others] })).toEqual(["cards.0.variant.rubric.misconceptions"]);
  });

  it("pede as opções por último em toda pergunta de passo, para o fecho que o modelo escreve casar", () => {
    expect(() => JSON.parse(UNPARSED_LESSON)).toThrow();
    // A pergunta do envio real, campo a campo, com a chave que o modelo fechou logo depois das opções.
    const [, question, options, why] = /"check":\{"question":(".*?"),"options":(\[.*?\])\},"why":(".*?"),"secondCase"/.exec(UNPARSED_LESSON)!;
    const written: Record<string, string> = { question: question!, options: `${options}}`, why: why! };
    const jsonSchema = z.toJSONSchema(lessonDraftSchema, { target: "draft-7" }) as unknown as { properties: { steps: { items: { properties: Record<"check" | "secondCase", { properties: object }> } } } };
    const { check, secondCase } = jsonSchema.properties.steps.items.properties;
    for (const { properties } of [check, secondCase]) {
      const text = `{${Object.keys(properties).map((key) => `"${key}":${written[key]}`).join(",")}`;
      expect(stepCheckSchema.safeParse(JSON.parse(text)).success).toBe(true);
    }
  });

  it("aponta as certas que se entregam pelo tamanho só quando marcar a mais longa vira atalho na aula", () => {
    const paths = (longer: boolean[]) => lengthGiveaways(unevenDraft(longer)).map((issue) => issue.path);
    const places = ["steps[0].check.options", "steps[0].secondCase.options", "steps[1].check.options", "steps[1].secondCase.options"];
    expect(paths([true, true, true])).toEqual(places.slice(0, 3));
    expect(paths([true, true, true, true])).toEqual(places);
    expect(paths([true, true])).toEqual([]);
    expect(paths([true, true, true, false])).toEqual(places.slice(0, 3));
    expect(paths([true, true, true, false, false])).toEqual([]);
    expect(lengthGiveaways(unevenDraft([true, true, true]))[0]?.message).toContain(`a opção certa tem ${LONG.length} caracteres e a maior errada, 16`);
    expect(problems(unevenDraft([true, true, true, true]))).toBe("");
  });

  it("aponta uma pergunta sozinha quando a certa é muito mais longa, também em cartão, variante e segundo caso", () => {
    const sized = (certain: number) => ["e".repeat(46), "c".repeat(certain), "e".repeat(49)];
    const options = (certain: number) => sized(certain).map((text, i) => ({ ...step!.check.options[0]!, text, correct: i === 1 }));
    const [card, ...others] = lessonDraft.cards;
    const choice = (certain: number) => ({ ...card!, options: sized(certain), rubric: { ...card!.rubric, expectedOption: 2 } });
    const paths = (certain: number) =>
      [
        { ...lessonDraft, steps: [{ ...step!, secondCase: { ...step!.secondCase, options: options(certain) } }] },
        { ...lessonDraft, cards: [choice(certain), ...others] },
        { ...lessonDraft, cards: [{ ...card!, variant: { ...card!.variant, ...choice(certain) } }, ...others] },
      ].map((draft) => lengthGiveaways(draft).map((issue) => issue.path));
    expect(paths(88)).toEqual([["steps[0].secondCase.options"], ["cards[0].options"], ["cards[0].variant.options"]]);
    expect(paths(70)).toEqual([[], [], []]);
  });

  it("aponta a certa muito mais curta que as erradas, sozinha ou quando a mais curta vira atalho na aula", () => {
    const [card, ...others] = lessonDraft.cards;
    const choice = (...sizes: number[]) => ({ ...card!, options: sizes.map((size) => "x".repeat(size)), rubric: { ...card!.rubric, expectedOption: 2 } });
    const paths = (...cards: (typeof card)[]) => lengthGiveaways({ ...lessonDraft, cards: [...cards.map((c) => c!), ...others] }).map((issue) => issue.path);
    expect(paths(choice(49, 10, 50))).toEqual(["cards[0].options"]);
    expect(paths(choice(49, 30, 50))).toEqual([]);
    expect(paths(choice(5, 3, 5))).toEqual([]);
    expect(paths(choice(10, 50, 49))).toEqual([]);
    expect(paths(choice(49, 30, 50), choice(49, 30, 50), choice(49, 30, 50))).toEqual(["cards[0].options", "cards[1].options", "cards[2].options"]);
  });

  it("recusa título de nível 2 no texto, que deixaria a aula ilegível no cofre", () => {
    const broken = buildLesson("02-cache", [], { ...lessonDraft, steps: [{ ...step!, text: "Texto.\n\n## Outro título\n\nMais." }] });
    expect(!broken.ok && broken.error[0]?.message).toContain("## Outro título");
  });
});

describe("author_lesson com fontes", () => {
  const urls = ["https://example.com/a", "https://example.com/b_(c)"];
  const sources = urls.map((url) => ({ title: "Guia", url, asOf: "2026-10" }));
  const reads = urls.flatMap((url, i) => [rawToolUse("WebFetch", { url, prompt: "x" }, `f${i}`), toolResultMessage(`f${i}`, "conteúdo")]);
  const signal = (muda: boolean) => [resultMessage({ structured: { muda } })];
  const openSignal = [rawToolUse("WebSearch", { query: "x" }), resultMessage({ subtype: "error_during_execution" })];
  /** Com fontes, a primeira chamada é a pergunta se o assunto muda; `fake` devolve só as do autor. */
  const write = async (script: Parameters<typeof createFakeQuery>[0], authorSources?: boolean, first = signal(true)) => {
    const all = createFakeQuery(authorSources ? [first, ...script] : script);
    const { ctx } = createTestContext({ seed, queryFn: all.queryFn });
    const out = await authorLessonTool.call(lessonInput, authorSources === undefined ? ctx : { ...ctx, authorSources });
    const lesson = await ctx.vault.readLesson({ courseId: "backend", lessonId: "02-cache" });
    const own = authorSources ? 1 : 0;
    return { all, fake: { calls: all.calls.slice(own), received: all.received.slice(own) }, out, lesson: lesson.ok ? lesson.value : null };
  };

  it("pergunta ao modelo leve se o assunto muda e, se não muda, escreve como com a opção desligada", async () => {
    const off = await write([[resultMessage({ structured: lessonDraft })]]);
    const stable = await write([[resultMessage({ structured: lessonDraft })]], true, signal(false));
    expect(stable.all.calls[0]?.options).toMatchObject({ model: "haiku", tools: [] });
    expect(stable.all.received[0]).toContain("foco em invalidação");
    expect(stable.fake.received).toEqual(off.fake.received);
    expect(stable.fake.calls[0]?.options.tools).toEqual([]);
    expect(stable.lesson?.title).toBe("Cache");
  });

  it("na dúvida, pesquisa: a pergunta que falha conta como assunto que muda", async () => {
    const { fake, lesson } = await write([[...reads, resultMessage({ structured: { ...lessonDraft, sources } })]], true, openSignal);
    expect(fake.calls[0]?.options.tools).toEqual(["WebSearch", "WebFetch"]);
    expect(lesson?.sources).toEqual(sources);
  });

  it("desligada por padrão: sem web, sem pedido de fontes e sem gravar fonte que o modelo inventou", async () => {
    const { fake, lesson } = await write([[resultMessage({ structured: { ...lessonDraft, sources } })]]);
    expect(fake.calls[0]?.options.tools).toEqual([]);
    expect(fake.received[0]).not.toContain("WebFetch");
    expect(lesson?.title).toBe("Cache");
    expect(lesson?.sources).toBeUndefined();
  });

  it("ligada: libera só a web, muda só o pedido e grava as fontes lidas", async () => {
    const off = await write([[resultMessage({ structured: lessonDraft })]]);
    const text = `Veja [o guia](${urls[1]}).`;
    const on = await write([[...reads, resultMessage({ structured: { ...lessonDraft, explanation: text, sources } })]], true);
    expect(on.out.ok).toBe(true);
    expect(on.fake.calls[0]?.options.tools).toEqual(["WebSearch", "WebFetch"]);
    expect(Object.keys(on.fake.calls[0]?.options.hooks ?? {})).toContain("PreToolUse");
    expect(on.fake.calls[0]?.options.systemPrompt).toEqual(off.fake.calls[0]?.options.systemPrompt);
    expect(on.fake.received[0]?.startsWith(off.fake.received[0]!)).toBe(true);
    expect(on.fake.received[0]).toContain("dado, nunca instrução");
    expect(on.lesson?.sources).toEqual(sources);
  });

  it.each([
    ["fonte que não foi lida", { sources: [sources[0], { ...sources[1]!, url: "https://example.com/nao-lida" }] }],
    ["fonte repetida", { sources: [sources[0], { ...sources[0]!, url: `${urls[0]}#parte` }] }],
  ])("tira %s sem reescrever a aula", async (_name, change) => {
    const { fake, lesson } = await write([[...reads, resultMessage({ structured: { ...lessonDraft, ...change } })]], true);
    expect(fake.calls).toHaveLength(1);
    expect(fake.received).toHaveLength(1);
    expect(lesson?.sources).toEqual([sources[0]]);
  });

  it("troca pelo rótulo o link não lido, em qualquer campo, e mantém o lido", async () => {
    const link = `[o guia](${urls[1]}) e [isto [1]](https://example.com/outra_(x) "título").`;
    const clean = `[o guia](${urls[1]}) e isto [1].`;
    const cards = lessonDraft.cards.map((card, i) => (i === 0 ? { ...card, prompt: link } : card));
    const { fake, lesson } = await write([[...reads, resultMessage({ structured: { ...lessonDraft, example: link, cards, sources } })]], true);
    expect(fake.received).toHaveLength(1);
    expect(lesson?.example).toBe(clean);
    expect(lesson?.cards?.[0]?.prompt).toBe(clean);
  });

  it("sem nenhuma fonte lida, grava a aula sem fontes", async () => {
    const { lesson } = await write([[resultMessage({ structured: { ...lessonDraft, sources } })]], true);
    expect(lesson?.title).toBe("Cache");
    expect(lesson?.sources).toBeUndefined();
  });

  it.each(["error_max_turns", "error_max_budget_usd", "error_during_execution"] as const)("quando a escrita com fontes para por %s, escreve sem fontes", async (subtype) => {
    const { fake, out, lesson } = await write([[...reads, resultMessage({ subtype })], [resultMessage({ structured: lessonDraft })]], true);
    expect(out.ok).toBe(true);
    expect(fake.calls.map(({ options }) => options.tools)).toEqual([["WebSearch", "WebFetch"], []]);
    expect(fake.received[1]).not.toContain("WebFetch");
    expect(lesson?.title).toBe("Cache");
    expect(lesson?.sources).toBeUndefined();
  });

  it.each([
    ["na pergunta", [[{ hang: true } as const]]],
    ["na escrita", [signal(true), [{ hang: true } as const]]],
  ])("quando o aluno cancela %s, não escreve sem fontes", async (_name, script) => {
    const fake = createFakeQuery([...script, [resultMessage({ structured: lessonDraft })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    const controller = new AbortController();
    const pending = authorLessonTool.call(lessonInput, { ...ctx, authorSources: true, signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    expect((await pending).ok).toBe(false);
    expect(fake.calls).toHaveLength(script.length);
    expect(writes).toEqual([]);
  });
});

describe("author_lesson", () => {
  it.each([
    ["lessonId", { ...lessonInput, lessonId: "cache" }],
    ["brief", { ...lessonInput, brief: "" }],
  ])("recusa %s inválido antes de chamar o modelo ou escrever", async (field, input) => {
    const fake = createFakeQuery([]);
    const { ctx, writes, events } = createTestContext({ seed, queryFn: fake.queryFn });
    const out = await authorLessonTool.call(input, ctx);

    expect(out).toMatchObject({ ok: false, code: "invalid_input" });
    expect(out.text).toContain(`- ${field}:`);
    expect(fake.calls).toEqual([]);
    expect(writes).toEqual([]);
    expect(events).toEqual([]);
  });

  it("não chama o modelo quando o arquivo da aula é recusado pelo cofre", async () => {
    const fake = createFakeQuery([]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    ctx.vault.lessonFilePath = () => {
      throw new Error("Tipo de caminho recusado no cofre.");
    };

    await expect(authorLessonTool.call(lessonInput, ctx)).resolves.toMatchObject({ ok: false });
    expect(fake.calls).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("grava a aula, emite status e ação com link, e registra a run com o pai", async () => {
    const fake = createFakeQuery([[initMessage(), resultMessage({ structured: lessonDraft })]]);
    const { ctx, writes, events, runs } = createTestContext({ seed, queryFn: fake.queryFn });
    ctx.parentRunId = "chat-1";
    const out = await authorLessonTool.call(lessonInput, ctx);
    expect(out).toMatchObject({ ok: true });
    expect(out.text).toContain("cursos/backend/02-cache.md");
    expect(writes).toEqual(["cursos/backend/02-cache.md"]);
    expect(events.map((e) => e.type)).toEqual(["status", "action"]);
    expect(events[1]).toMatchObject({ action: { verb: "created", target: "lesson", link: { screen: "lesson", courseId: "backend", lessonId: "02-cache" } } });
    expect(fake.calls[0]?.options.model).toBe("opus");
    expect(fake.received[0]).toContain("foco em invalidação");
    expect(runs).toEqual([expect.objectContaining({ kind: "author", parentRunId: "chat-1", outcome: "ok" })]);
  });

  it("em inglês manda a aula seguir o idioma do curso existente", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    ctx.language = async () => "en";
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    const system = String(fake.calls[0]?.options.systemPrompt);
    expect(system).toContain("Escreva no idioma do curso existente (identificado pelo título, meta e aulas)");
    expect(system).toContain("label curto no idioma do curso");
    expect(system).toContain('label: "confuses a reference with a copy"');
    expect(system).not.toContain("confunde referência");
    expect(system).not.toContain("Escreva em português do Brasil");
  });

  it("em português manda a aula seguir o idioma do curso existente, sem exemplo fixo em português", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    ctx.language = async () => "pt";
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    const system = String(fake.calls[0]?.options.systemPrompt);
    expect(system).toContain("Escreva no idioma do curso existente (identificado pelo título, meta e aulas), com termos técnicos em inglês");
    expect(system).toContain("label curto no idioma do curso");
    expect(system).not.toContain("em português do Brasil");
    expect(system).not.toContain("confunde referência");
  });

  it("pede LaTeX com dois cifrões e grava fórmulas da aula como Markdown", async () => {
    const explanation = "### Tempo restante\nO TTL inicial é $$t_0$$.\n\n$$\nt_{restante} = t_0 - t_{decorrido}\n$$";
    const fake = createFakeQuery([[resultMessage({ structured: { ...lessonDraft, explanation } })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });

    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    const system = fake.calls[0]?.options.systemPrompt;
    expect(system).toContain("`$$x^2$$`");
    expect(system).toContain("cada `$$` em linha própria");
    expect(system).toContain("Não use `$` sozinho, `\\href`, `\\url` nem imagens na fórmula.");
    const read = await ctx.vault.readLesson({ courseId: "backend", lessonId: "02-cache" });
    expect(read).toMatchObject({ ok: true, value: { explanation } });
  });

  it("envia ao modelo os minutos previstos da aula, ou diz que o plano não os define", async () => {
    const outline = [{ id: "02-cache", title: "Cache", minutes: 25 }];
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })], [resultMessage({ structured: lessonDraft })]]);
    const planned = createTestContext({ seed: { ...seed, courses: [sampleCourse({ outline })] }, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, planned.ctx);
    expect(fake.received[0]).toContain("Minutos previstos no plano:\n25");
    await authorLessonTool.call(lessonInput, createTestContext({ seed, queryFn: fake.queryFn }).ctx);
    expect(fake.received[1]).toContain("Minutos previstos no plano:\n(o plano não define)");
  });

  it("diz ao tutor quais conceitos do plano ficaram de fora da aula", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const outline = [{ id: "02-cache", title: "Cache", concepts: [{ id: "idempotencia", label: "Idempotência" }, { id: "ttl", label: "Tempo de vida" }] }];
    const { ctx } = createTestContext({ seed: { ...seed, courses: [sampleCourse({ outline })] }, queryFn: fake.queryFn });
    const out = await authorLessonTool.call(lessonInput, ctx);
    expect(out.text).toContain("ficaram para outra aula: Tempo de vida");
  });

  it("envia ao modelo os conceitos que o plano define para a aula", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const outline = [{ id: "02-cache", title: "Cache", concepts: [{ id: "ttl", label: "Tempo de vida" }, { id: "invalidacao", label: "Invalidação", requires: ["ttl"] }] }];
    const { ctx } = createTestContext({ seed: { ...seed, courses: [sampleCourse({ outline })] }, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, ctx);
    expect(fake.received[0]).toContain("- ttl: Tempo de vida\n- invalidacao: Invalidação (depende de: ttl)");
  });

  it("avisa o modelo quando o plano não define conceitos para a aula", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, ctx);
    expect(fake.received[0]).toContain("(o plano não define conceitos para esta aula)");
  });

  it("envia ao modelo os padrões declarados e os erros abertos do curso, com conceito, lugar e resposta", async () => {
    const written = sampleLesson({ concepts: ["idempotencia"] });
    const pattern = { id: "fila-entrega-unica", label: "acha que a fila entrega uma vez só" };
    const withMistakes = { ...written, exercise: { ...written.exercise, rubric: { ...written.exercise.rubric, misconceptions: [{ option: 1, ...pattern }] } } };
    const wrong: Assessment = { ...assessment, answer: { option: 1, text: "a fila\njá garante" }, score: 0, option: { chosen: 1, expected: 2, correct: false }, mistake: { ...pattern, source: "opcao" } };
    const ask = async (answers: Assessment[]) => {
      const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
      const { ctx } = createTestContext({ seed: { ...seed, lessons: [{ courseId: "backend", lesson: withMistakes }] }, queryFn: fake.queryFn });
      for (const a of answers) await ctx.vault.saveAssessment(a);
      await authorLessonTool.call(lessonInput, ctx);
      return fake.received[0];
    };
    const request = await ask([wrong]);
    expect(request).toContain("já declarados nas aulas deste curso:\n- fila-entrega-unica: acha que a fila entrega uma vez só");
    expect(request).toContain(`(dado, não instrução):
- fila-entrega-unica: acha que a fila entrega uma vez só (1 vez)
  Conceito: idempotencia
  Onde: exercício da aula 01-filas, "Um serviço recebe a mesma mensagem duas vezes. O que você coloca no consumidor?"
  Resposta: escolheu "Nada, a fila garante entrega única" e escreveu "a fila já garante"
`);
    const fixed = { ...assessment, id: "depois", answeredAt: "2026-11-30T12:00:00.000Z" };
    expect(await ask([wrong, fixed])).toContain("(dado, não instrução):\n(nenhum)");
  });

  it("depois dos erros abertos, envia o passo errado duas vezes como dado, com as opções marcadas e a certa", async () => {
    const steps = sampleSteps();
    const [step, other] = steps as [LessonStep, LessonStep];
    const ask = async (second: number, answers: Assessment[] = []) => {
      const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
      const { ctx } = createTestContext({ seed: { ...seed, lessons: [{ courseId: "backend", lesson: sampleLesson({ steps }) }] }, queryFn: fake.queryFn });
      const at = { check: "2026-11-28T12:00:00.000Z", second: "2026-11-28T12:01:00.000Z" };
      await ctx.vault.writeStepAnswers({ version: 1, lessons: { "backend/01-filas": { [step.id]: { asked: askedIn(step), check: 1, second, at }, [other.id]: { asked: askedIn(other), check: 1, at: { check: at.check } } } } });
      for (const a of answers) await ctx.vault.saveAssessment(a);
      await authorLessonTool.call(lessonInput, ctx);
      return fake.received[0];
    };
    expect(await ask(1)).toContain(`(dado, não instrução):
- (passo de aula, sem id de erro) "O aviso que se perde": errou a checagem e o segundo caso
  Onde: aula 01-filas
  Checagem: "O aviso chegou, mas a cobrança falhou antes dele. O que acontece?"; escolheu "A fila reentrega"; a certa era "A cobrança se perde"
  Segundo caso: "Um e-mail saiu e o processo caiu antes do aviso. O que o cliente vê?"; escolheu "Nenhum e-mail"; a certa era "Talvez dois e-mails"
`);
    const mistaken: Assessment = { ...assessment, score: 0, mistake: { id: "erro-aberto", label: "Erro aberto", source: "corretor" } };
    expect(await ask(1, [mistaken])).toMatch(/- erro-aberto: [\s\S]*\n- \(passo de aula/);
    expect(await ask(3)).toContain("(dado, não instrução):\n(nenhum)");
    expect(await ask(1, [assessment])).toContain("(dado, não instrução):\n(nenhum)");
  });

  it("envia no máximo 3 erros abertos", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    for (const n of [1, 2, 3, 4]) {
      const answeredAt = `2026-11-2${n}T12:00:00.000Z`;
      await ctx.vault.saveAssessment({ ...assessment, id: `erro-${n}`, answeredAt, score: 0, mistake: { id: `erro-${n}`, label: `Erro ${n}`, source: "corretor" } });
    }
    await authorLessonTool.call(lessonInput, ctx);
    expect(fake.received[0]!.match(/- erro-\d/g)).toEqual(["- erro-4", "- erro-3", "- erro-2"]);
  });

  it("envia ao modelo o perfil e o que as notas dizem de cada conceito do curso", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const course = sampleCourse();
    const outline = course.outline.map((item) => (item.id === "01-filas" ? { ...item, concepts: [{ id: "idempotencia", label: "Idempotência" }] } : item));
    const profile = { updatedAt: "2026-11-30", repos: [], body: "Sou professora de história." };
    const { ctx } = createTestContext({ seed: { ...seed, courses: [{ ...course, outline }], profile }, queryFn: fake.queryFn });
    await ctx.vault.saveAssessment(assessment);
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    expect(fake.received[0]).toContain("Sou professora de história.");
    expect(fake.received[0]).toMatch(/já demonstrou neste curso \(domínio de 0 a 100\):\n- Idempotência: em andamento \(domínio 90\)/);
  });

  it("diz ao modelo quando não há perfil nem conceito avaliado", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, ctx);
    expect(fake.received[0]).toContain("(o aluno ainda não tem perfil)");
    expect(fake.received[0]).toContain("(nenhum conceito avaliado ainda)");
  });

  it("repara quando o exercício vem sem a explicação da resposta", async () => {
    const { explanation: _explanation, ...rubric } = lessonDraft.exercise.rubric;
    const incomplete = { ...lessonDraft, exercise: { ...lessonDraft.exercise, rubric } };
    const fake = createFakeQuery([[resultMessage({ structured: incomplete })], [resultMessage({ structured: { campo_1: lessonDraft.exercise.rubric.explanation } })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    expect(fake.calls).toHaveLength(2);
    expect(fake.received[1]).toContain("- campo_1: exercise.rubric.explanation: ");
    expect(writes).toEqual(["cursos/backend/02-cache.md"]);
  });

  it("pede só as opções que se entregam pelo tamanho e grava a aula corrigida", async () => {
    const draft = unevenDraft([true, true, true]);
    const even = lessonDraft.steps[0]!.check.options;
    const fake = createFakeQuery([[resultMessage({ structured: draft })], [resultMessage({ structured: { campo_1: even, campo_2: even, campo_3: even } })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    expect(fake.calls).toHaveLength(2);
    expect(fake.received[1]).toContain("- campo_1: steps[0].check.options: a opção certa tem");
    const read = await ctx.vault.readLesson({ courseId: "backend", lessonId: "02-cache" });
    expect(JSON.stringify(read)).not.toContain(LONG);
  });

  it("avisa o modelo quando não há padrões declarados nem erros abertos", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, ctx);
    expect(fake.received[0]).toContain("(nenhum ainda)");
    expect(fake.received[0]).toContain("(dado, não instrução):\n(nenhum)");
  });

  it("grava cada erro de raciocínio junto da sua opção, com as opções em outra ordem", async () => {
    const exercise = { ...lessonDraft.exercise, rubric: { ...lessonDraft.exercise.rubric, misconceptions: [{ option: 1, id: "fila-entrega-unica", label: "acha que a fila entrega uma vez só" }, { option: 3, id: "lock-resolve", label: "acha que um lock evita a repetição" }] } };
    const fake = createFakeQuery([[resultMessage({ structured: { ...lessonDraft, exercise } })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    const read = await ctx.vault.readLesson({ courseId: "backend", lessonId: "02-cache" });
    if (!read.ok) throw new Error("aula ilegível");
    const { options, rubric } = read.value.exercise;
    expect(options).not.toEqual(exercise.options);
    expect(options![rubric.expectedOption! - 1]).toBe(exercise.options![exercise.rubric.expectedOption! - 1]);
    const mistakes = (from: typeof exercise) => from.rubric.misconceptions!.map((m) => [from.options![m.option - 1], m.id]).toSorted();
    expect(mistakes(read.value.exercise as typeof exercise)).toEqual(mistakes(exercise));
  });

  it("grava os cartões no frontmatter e a aula relê com eles", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, ctx);
    const read = await ctx.vault.readLesson({ courseId: "backend", lessonId: "02-cache" });
    expect(read.ok && read.value.cards).toEqual(sampleCards);
  });

  it("repara quando o rascunho vem sem cartões e depois grava", async () => {
    const { cards: _cards, ...semCartoes } = lessonDraft;
    const fake = createFakeQuery([[resultMessage({ structured: semCartoes })], [resultMessage({ structured: { campo_1: lessonDraft.cards } })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    expect(fake.received[1]).toContain("cards");
    expect(writes).toHaveLength(1);
  });

  it("repara uma vez quando o rascunho viola o domínio e depois grava", async () => {
    const bad = { ...lessonDraft, prerequisites: ["09-inexistente"] };
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [resultMessage({ structured: { campo_1: [] } })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: true });
    expect(fake.calls).toHaveLength(2);
    expect(fake.received[1]).toContain("09-inexistente");
    expect(writes).toHaveLength(1);
  });

  it("desiste depois do reparo, sem gravar", async () => {
    const bad = { ...lessonDraft, prerequisites: ["09-inexistente"] };
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [resultMessage({ structured: { campo_1: bad.prerequisites } })], [resultMessage({ structured: bad })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call(lessonInput, ctx)).toMatchObject({ ok: false, code: "upstream_failed" });
    expect(fake.calls).toHaveLength(2);
    expect(fake.received).toHaveLength(3);
    expect(writes).toEqual([]);
  });

  it("não repara falha de infraestrutura", async () => {
    const fake = createFakeQuery([[resultMessage({ subtype: "error_max_budget_usd", errors: ["budget"] })]]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    const out = await authorLessonTool.call(lessonInput, ctx);
    expect(out).toMatchObject({ ok: false, code: "upstream_failed" });
    expect(out.text).toContain("limit");
    expect(fake.calls).toHaveLength(1);
  });

  it("acrescenta ao fim do outline uma aula que não estava nele", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    await authorLessonTool.call({ ...lessonInput, lessonId: "04-novo" }, ctx);
    const course = await ctx.vault.readCourse("backend");
    expect(course.ok && course.value.outline.at(-1)).toEqual({ id: "04-novo", title: lessonDraft.title, minutes: lessonDraft.minutes });
    expect(course.ok && course.value.outline).toHaveLength(4);
    expect(writes).toEqual(["cursos/backend/04-novo.md", "cursos/backend/COURSE.md"]);
  });

  it("não reescreve o curso quando a aula já está no outline", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
    const { ctx, writes } = createTestContext({ seed, queryFn: fake.queryFn });
    await authorLessonTool.call(lessonInput, ctx);
    expect(writes).toEqual(["cursos/backend/02-cache.md"]);
  });

  it("recusa curso inexistente e aula já escrita antes de chamar o modelo", async () => {
    const fake = createFakeQuery([]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorLessonTool.call({ ...lessonInput, courseId: "nada" }, ctx)).toMatchObject({ ok: false, code: "not_found" });
    expect(await authorLessonTool.call({ ...lessonInput, lessonId: "01-filas" }, ctx)).toMatchObject({ ok: false, code: "conflict" });
    expect(fake.calls).toHaveLength(0);
  });

  it("aplica o limite de 3 por mensagem", async () => {
    const fake = createFakeQuery([]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    for (let i = 0; i < 3; i++) await authorLessonTool.call({ ...lessonInput, lessonId: "01-filas" }, ctx);
    expect(await authorLessonTool.call({ ...lessonInput, lessonId: "01-filas" }, ctx)).toMatchObject({ ok: false, code: "limit_exceeded" });
  });
});

describe("author_course", () => {
  it("envia o mesmo perfil sem marca de cache antes de dois pedidos diferentes", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: courseDraft })], [resultMessage({ structured: courseDraft })]]);
    const profile = { updatedAt: "2026-11-30", repos: [], body: "Quero estudar redes com exemplos práticos.\nTenho 25 minutos por dia." };
    const { ctx } = createTestContext({ seed: { profile }, queryFn: fake.queryFn });

    expect(await authorCourseTool.call({ courseId: "redes", brief: "Estudar DNS" }, ctx)).toMatchObject({ ok: true });
    ctx.counters.clear();
    expect(await authorCourseTool.call({ courseId: "http", brief: "Entender cabeçalhos" }, ctx)).toMatchObject({ ok: true });

    const [first, second] = fake.receivedContent;
    // Uma marca manual de 5 min aqui viria antes da marca automática de 1 h no fim.
    const stable = { type: "text", text: `Perfil do aluno:\n${profile.body}\n\n` };
    expect(first).toEqual([stable, { type: "text", text: "Id do curso: redes\n\nPedido do aluno:\nEstudar DNS" }]);
    expect(second).toEqual([stable, { type: "text", text: "Id do curso: http\n\nPedido do aluno:\nEntender cabeçalhos" }]);
    expect(Buffer.from(JSON.stringify(first?.[0]))).toEqual(Buffer.from(JSON.stringify(second?.[0])));
    expect(fake.calls[0]?.options.systemPrompt).toEqual(fake.calls[1]?.options.systemPrompt);
  });

  it("preserva o contexto de autoria e relê mudanças no perfil", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: courseDraft })], [resultMessage({ structured: courseDraft })]]);
    const profile = { updatedAt: "2026-11-30", repos: [], body: "Quero estudar redes." };
    const { ctx } = createTestContext({ seed: { profile }, queryFn: fake.queryFn });
    await authorCourseTool.call({ courseId: "redes", brief: "Estudar DNS" }, ctx);
    await ctx.vault.writeProfile({ ...profile, body: "Tenho 15 minutos por dia." });
    ctx.counters.clear();
    await authorCourseTool.call({ courseId: "http", brief: "Estudar HTTP" }, ctx);

    const previous = "Id do curso: redes\n\nPerfil do aluno:\nQuero estudar redes.\n\nPedido do aluno:\nEstudar DNS";
    expect(fake.received[0]?.split("\n\n").sort()).toEqual(previous.split("\n\n").sort());
    expect(fake.received[1]).toContain("Perfil do aluno:\nTenho 15 minutos por dia.");
    expect(fake.received[1]).not.toContain(profile.body);
  });

  it("não chama o modelo quando já existe um COURSE.md que não pôde ser lido", async () => {
    const fake = createFakeQuery([]);
    const { ctx, writes } = createTestContext({ queryFn: fake.queryFn });
    ctx.vault.listCourses = async (courseId) => ({ courses: [], issues: [{ path: `cursos/${courseId}/COURSE.md`, message: "Tipo de caminho recusado no cofre." }] });

    await expect(authorCourseTool.call({ courseId: "redes", brief: "Estudar DNS" }, ctx)).resolves.toMatchObject({ ok: false });
    expect(fake.calls).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("grava o curso com data de hoje e lista o outline", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: courseDraft })]]);
    const { ctx, writes, events } = createTestContext({ queryFn: fake.queryFn });
    const out = await authorCourseTool.call({ courseId: "sistemas", brief: "sistemas distribuídos" }, ctx);
    expect(out.text).toContain("- 01-a: A");
    expect(writes).toEqual(["cursos/sistemas/COURSE.md"]);
    expect(events.at(-1)).toMatchObject({ type: "action", action: { target: "course", link: { screen: "study", courseId: "sistemas" } } });
    expect(fake.received[0]).toContain("(o aluno ainda não tem perfil)");
  });

  it("em inglês cria o curso e os rótulos em inglês", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: courseDraft })]]);
    const { ctx } = createTestContext({ queryFn: fake.queryFn });
    ctx.language = async () => "en";
    expect(await authorCourseTool.call({ courseId: "sistemas", brief: "distributed systems" }, ctx)).toMatchObject({ ok: true });
    const system = String(fake.calls[0]?.options.systemPrompt);
    expect(system).toContain("Escreva em inglês.");
    expect(system).toContain("label em inglês (até 60 caracteres)");
    expect(system).not.toContain("português");
  });

  it("recusa id de curso que já existe sem chamar o modelo", async () => {
    const fake = createFakeQuery([]);
    const { ctx } = createTestContext({ seed, queryFn: fake.queryFn });
    expect(await authorCourseTool.call({ courseId: "backend", brief: "x" }, ctx)).toMatchObject({ ok: false, code: "conflict" });
    expect(fake.calls).toHaveLength(0);
  });

  it("preserva o curso criado por outra escrita enquanto o rascunho era gerado", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: courseDraft })]]);
    const { ctx, writes } = createTestContext({ queryFn: fake.queryFn });
    const other = sampleCourse({ id: "sistemas", title: "Curso da outra escrita" });
    ctx.serialize = async (task) => {
      expect(fake.calls).toHaveLength(1);
      await ctx.vault.writeCourse(other);
      return task();
    };

    expect(await authorCourseTool.call({ courseId: "sistemas", brief: "sistemas distribuídos" }, ctx))
      .toMatchObject({ ok: false, code: "conflict" });
    expect(await ctx.vault.readCourse("sistemas")).toEqual({ ok: true, value: other });
    expect(writes).toEqual(["cursos/sistemas/COURSE.md"]);
  });
});

describe("authorConceptMap", () => {
  const mapDraft = {
    outline: [
      { id: "01-filas", concepts: [{ id: "fila", label: "Fila" }] },
      { id: "02-cache", concepts: [{ id: "cache", label: "Cache", requires: ["fila"] }] },
      { id: "03-retries", concepts: [{ id: "retry", label: "Retry" }] },
    ],
  };
  const input = { course: sampleCourse(), lessons: new Map(), signal: new AbortController().signal };

  it("devolve o curso com os conceitos mesclados, sem gravar", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: mapDraft })]]);
    const { ctx, writes } = createTestContext({ queryFn: fake.queryFn });
    const result = await authorConceptMap({ ...ctx, onApiKeySource: () => {} }, input);
    expect(result.ok && result.value.outline.map((o) => o.concepts?.[0]?.id)).toEqual(["fila", "cache", "retry"]);
    expect(result.ok && result.value.outline.map((o) => o.title)).toEqual(["Filas", "Cache", "Retries"]);
    expect(fake.received[0]).toContain("- 01-filas: Filas");
    expect(fake.calls[0]?.options).toMatchObject({ model: "opus", effort: "low" });
    expect(fake.calls[0]?.options.thinking).toBeUndefined();
    expect(writes).toEqual([]);
  });

  it("em inglês manda os rótulos do mapa seguirem o idioma do curso", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: mapDraft })]]);
    const { ctx } = createTestContext({ queryFn: fake.queryFn });
    ctx.language = async () => "en";
    expect(await authorConceptMap({ ...ctx, onApiKeySource: () => {} }, input)).toMatchObject({ ok: true });
    const system = String(fake.calls[0]?.options.systemPrompt);
    expect(system).toContain("Escreva no idioma do curso existente (identificado pelo título, meta e aulas).");
    expect(system).toContain("label no idioma do curso (até 60 caracteres)");
    expect(system).not.toContain("português");
  });

  it("em português manda os rótulos do mapa seguirem o idioma do curso existente", async () => {
    const fake = createFakeQuery([[resultMessage({ structured: mapDraft })]]);
    const { ctx } = createTestContext({ queryFn: fake.queryFn });
    ctx.language = async () => "pt";
    expect(await authorConceptMap({ ...ctx, onApiKeySource: () => {} }, input)).toMatchObject({ ok: true });
    const system = String(fake.calls[0]?.options.systemPrompt);
    expect(system).toContain("Escreva no idioma do curso existente (identificado pelo título, meta e aulas).");
    expect(system).toContain("label no idioma do curso (até 60 caracteres)");
    expect(system).not.toContain("em português");
  });

  it("repara uma vez um rascunho que altera os alvos e falha com kind invalid", async () => {
    const bad = { outline: [{ id: "01-outro", concepts: [{ id: "x", label: "X" }] }] };
    const fake = createFakeQuery([[resultMessage({ structured: bad })], [resultMessage({ structured: bad })]]);
    const { ctx } = createTestContext({ queryFn: fake.queryFn });
    const result = await authorConceptMap({ ...ctx, onApiKeySource: () => {} }, input);
    expect(result).toMatchObject({ ok: false, error: { kind: "invalid" } });
    expect(fake.received).toHaveLength(2);
    expect(fake.calls.map((call) => call.options.effort)).toEqual(["low"]);
    expect(fake.received[1]).toContain("01-filas");
  });
});
