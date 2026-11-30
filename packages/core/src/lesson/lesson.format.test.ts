import { describe, expect, it } from "vitest";
import { formatLessonMarkdown, parseLessonMarkdown } from "./lesson.format.ts";
import { sampleCards, sampleLesson } from "./lesson.test-data.ts";

describe("formato da aula", () => {
  it("faz ida e volta sem perder nada", () => {
    const lesson = sampleLesson();
    const parsed = parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson));
    expect(parsed).toEqual({ ok: true, value: lesson });
  });

  it("faz ida e volta com cartões", () => {
    const lesson = sampleLesson({ cards: sampleCards() });
    expect(parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson))).toEqual({ ok: true, value: lesson });
  });

  it("faz ida e volta sem check nem prerequisites", () => {
    const { check: _check, prerequisites: _pre, ...rest } = sampleLesson();
    const lesson = { ...rest };
    expect(parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson))).toEqual({ ok: true, value: lesson });
  });

  it("aceita fim de linha CRLF", () => {
    const md = formatLessonMarkdown(sampleLesson()).replace(/\n/g, "\r\n");
    const parsed = parseLessonMarkdown("03-filas", md);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.example).toBe("Um exemplo com `código`.");
  });

  it("recusa options em exercício do tipo explicar", () => {
    const base = sampleLesson();
    const lesson = { ...base, exercise: { ...base.exercise, kind: "explicar" as const } };
    const parsed = parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error.path).toBe("exercise.options");
      expect(parsed.error.message).toContain("não aceitam options");
    }
  });

  it("recusa expectedOption fora do intervalo", () => {
    const base = sampleLesson();
    const lesson = { ...base, exercise: { ...base.exercise, rubric: { ...base.exercise.rubric, expectedOption: 9 } } };
    const parsed = parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson));
    expect(parsed.ok).toBe(false);
  });

  it("recusa seções fora de ordem com mensagem clara", () => {
    const md = formatLessonMarkdown(sampleLesson()).replace("## Explicação", "## Troca").replace("## Exemplo", "## Explicação").replace("## Troca", "## Exemplo");
    const parsed = parseLessonMarkdown("03-filas", md);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error.message).toContain("nesta ordem");
  });

  it("recusa seção ausente e seção desconhecida", () => {
    const md = formatLessonMarkdown(sampleLesson());
    const semExemplo = parseLessonMarkdown("03-filas", md.slice(0, md.indexOf("## Exemplo")));
    expect(!semExemplo.ok && semExemplo.error.message).toContain('Falta a seção "## Exemplo"');
    const extra = parseLessonMarkdown("03-filas", `${md}\n## Extra\n\ntexto\n`);
    expect(!extra.ok && extra.error.message).toContain("## Extra");
  });

  it("aponta o campo do frontmatter inválido", () => {
    const md = formatLessonMarkdown(sampleLesson()).replace("minutes: 15", "minutes: 90");
    const parsed = parseLessonMarkdown("03-filas", md);
    expect(!parsed.ok && parsed.error.path).toBe("minutes");
  });

  it("recusa arquivo sem frontmatter e id inválido", () => {
    expect(parseLessonMarkdown("03-filas", "## Explicação\n").ok).toBe(false);
    expect(parseLessonMarkdown("Filas", formatLessonMarkdown(sampleLesson())).ok).toBe(false);
  });

  it("faz ida e volta com concepts", () => {
    const lesson = sampleLesson({ concepts: ["idempotencia", "entrega-ao-menos-uma-vez"] });
    expect(parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson))).toEqual({ ok: true, value: lesson });
  });

  it("recusa concepts repetidos ou com id inválido", () => {
    const repetidos = sampleLesson({ concepts: ["filas", "filas"] });
    const parsed = parseLessonMarkdown(repetidos.id, formatLessonMarkdown(repetidos));
    expect(!parsed.ok && parsed.error.path).toBe("concepts");
    expect(!parsed.ok && parsed.error.message).toContain("conceitos repetidos");
    const invalido = sampleLesson({ concepts: ["Filas"] });
    expect(parseLessonMarkdown(invalido.id, formatLessonMarkdown(invalido)).ok).toBe(false);
  });
});
