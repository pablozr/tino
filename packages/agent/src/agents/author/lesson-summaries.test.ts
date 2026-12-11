import { describe, expect, it } from "vitest";
import { createFakeQuery } from "../../runtime/claude/fake-query.test-data.ts";
import { resultMessage } from "../../runtime/claude/sdk-messages.test-data.ts";
import { createTestContext, sampleDraftCards, sampleCourse, sampleLesson } from "../../testing/tool-test-data.ts";
import { authorLessonTool } from "../../tools/author-lesson.tool.ts";

const title = "Limites de tentativa no pico";
const lessonId = "99-limites-de-tentativa";
const themes = [
  "requisições HTTP", "timeouts distribuídos", "recuperação de falhas", "limites de conexão",
  "repetição de requisições", "chaves de idempotência", "retentativas com jitter", "filas de mensagens",
  "confirmação de entrega", "eventos duplicados", "limites de vazão", "circuit breaker",
];
const { id: _id, ...draft } = sampleLesson({ title, concepts: ["limite-de-tentativa"], prerequisites: ["02-producao"] });
const lessonDraft = { ...draft, cards: sampleDraftCards };

function fixture(size = 12) {
  const written = themes.slice(0, size).map((theme, i) => sampleLesson({
    id: `${String(i + 1).padStart(2, "0")}-producao`,
    title: `Entendendo ${theme} em serviços`,
    summary: `Analisa ${theme} no serviço fictício de reservas, compara os modos de falha no pico e usa métricas e testes locais para decidir qual correção cabe no requisito de disponibilidade.`,
    concepts: [i === 1 ? "timeout" : i === 6 ? "jitter" : `conceito-${i + 1}`],
  }));
  const course = sampleCourse({
    title: "Serviços de reservas resilientes",
    goal: "Diagnosticar falhas sem perder reservas",
    outline: [
      ...written.map((lesson) => ({ id: lesson.id, title: lesson.title, concepts: [{ id: lesson.concepts![0]!, label: lesson.title }] })),
      {
        id: lessonId, title,
        concepts: [
          { id: "limite-de-tentativa", label: "Limite de tentativa", requires: size > 6 ? ["timeout", "jitter"] : ["timeout", "conceito-5"] },
          { id: "parada", label: "Parada", requires: ["limite-de-tentativa"] },
        ],
      },
    ],
  });
  return { course, written };
}

async function author(data: ReturnType<typeof fixture>, options: { brief?: string; id?: string; unreadable?: string; listingIncomplete?: boolean } = {}) {
  const fake = createFakeQuery([[resultMessage({ structured: lessonDraft })]]);
  const { ctx, writes } = createTestContext({
    seed: { courses: [data.course], lessons: data.written.map((lesson) => ({ courseId: data.course.id, lesson })) },
    queryFn: fake.queryFn,
  });
  const { readLesson, listCourses } = ctx.vault;
  if (options.unreadable) {
    ctx.vault.readLesson = (ref) => ref.lessonId === options.unreadable
      ? Promise.resolve({ ok: false, error: { message: "Aula mudou durante a leitura." } })
      : readLesson(ref);
  }
  if (options.listingIncomplete) {
    ctx.vault.listCourses = async () => ({
      ...(await listCourses()),
      issues: [{ path: "cursos/backend/04-producao.md", message: "Aula inválida." }],
    });
  }
  const outcome = await authorLessonTool.call({ courseId: data.course.id, lessonId: options.id ?? lessonId, brief: options.brief ?? title }, ctx);
  expect(outcome.ok).toBe(true);
  expect(fake.received).toHaveLength(1);
  return { prompt: fake.received[0]!, writes };
}

const writtenBlock = (prompt: string) => prompt.split("Aulas já escritas (possíveis pré-requisitos):\n")[1]!.split("\n\nConceitos desta aula no plano:")[0]!;
const fullBlock = (written: ReturnType<typeof fixture>["written"]) =>
  written.map((lesson) => `- ${lesson.id}: ${lesson.title} (${lesson.summary})`).join("\n");

describe("resumos de aulas já escritas no author_lesson", () => {
  it("conserva ids, títulos, resumos das dependências e da aula anterior na entrada real do autor", async () => {
    const data = fixture();
    const unrelated = data.written[3]!;
    unrelated.exercise.rubric.misconceptions = [{ option: 1, id: "conexao-ilimitada", label: "abre conexões sem limite" }];
    const { prompt, writes } = await author(data);
    const block = writtenBlock(prompt);
    const retained = [1, 6, 11];
    for (const [i, lesson] of data.written.entries()) {
      expect(block.split("\n")).toContain(`- ${lesson.id}: ${lesson.title}${retained.includes(i) ? ` (${lesson.summary})` : ""}`);
    }
    expect(block).toContain("Aulas listadas sem resumo também já existem.");
    expect(prompt).toContain(unrelated.exercise.rubric.misconceptions[0]!.label);
    expect(prompt).toContain("- limite-de-tentativa: Limite de tentativa (depende de: timeout, jitter)");
    expect(prompt).toContain("Pedido do aluno:\n" + title);
    expect(writes).toEqual([`cursos/backend/${lessonId}.md`]);
    expect(Math.round(([...fullBlock(data.written)].length - [...block].length) / 4)).toBeGreaterThan(400);
  });

  it.each([
    ["assunto novo", { id: "98-novo" }],
    ["pedido com referência ambígua", { brief: `${title}, usando o exemplo daquela outra aula` }],
    ["aula ilegível depois de listar", { unreadable: "04-producao" }],
    ["lista com aula inválida no curso", { listingIncomplete: true }],
  ])("mantém a entrada integral em %s", async (_, options) => {
    const data = fixture();
    expect(writtenBlock((await author(data, options)).prompt)).toBe(fullBlock(data.written));
  });

  it("mantém a entrada integral quando a economia fica abaixo do piso", async () => {
    const data = fixture(6);
    expect(writtenBlock((await author(data)).prompt)).toBe(fullBlock(data.written));
  });

  it("mantém a entrada integral quando outra aula do plano não tem mapa", async () => {
    const data = fixture();
    const item = data.course.outline[3]!;
    data.course.outline[3] = { id: item.id, title: item.title };
    expect(writtenBlock((await author(data)).prompt)).toBe(fullBlock(data.written));
  });

  it.each(["07-producao", "12-producao"])("mantém a entrada integral se falta a aula %s", async (missing) => {
    const data = fixture();
    data.written = data.written.filter((lesson) => lesson.id !== missing);
    expect(writtenBlock((await author(data)).prompt)).toBe(fullBlock(data.written));
  });

  it("mantém a entrada integral se a aula escrita não ensina a dependência indicada no mapa", async () => {
    const data = fixture();
    data.written[6]!.concepts = ["outro-conceito"];
    expect(writtenBlock((await author(data)).prompt)).toBe(fullBlock(data.written));
  });

  it("mantém a entrada integral se há uma aula escrita fora do plano", async () => {
    const data = fixture();
    data.written.push(sampleLesson({ id: "13-fora-do-plano" }));
    expect(writtenBlock((await author(data)).prompt)).toBe(fullBlock(data.written));
  });
});
