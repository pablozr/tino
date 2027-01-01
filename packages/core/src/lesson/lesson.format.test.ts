import { describe, expect, it } from "vitest";
import { formatLessonMarkdown, parseLessonMarkdown } from "./lesson.format.ts";
import { sampleCards, sampleLesson, sampleSteps } from "./lesson.test-data.ts";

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

  it("faz ida e volta com fontes e recusa fonte sem https ou sem data e versão", () => {
    const source = { title: "Guia de filas", url: "https://example.com/filas", asOf: "versão 4.2" };
    const lesson = sampleLesson({ sources: [source] });
    expect(parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson))).toEqual({ ok: true, value: lesson });
    for (const broken of [{ ...source, url: "http://example.com/filas" }, { ...source, asOf: "" }]) {
      expect(parseLessonMarkdown(lesson.id, formatLessonMarkdown({ ...lesson, sources: [broken] })).ok).toBe(false);
    }
  });

  it("faz ida e volta com mermaid, svg, tabela e destaque na explicação, mesmo com \"## \" dentro dos blocos", () => {
    // Conteúdo fictício: o autor pode misturar esses blocos na explicação.
    const explanation = [
      "### Fluxo",
      "",
      "```mermaid",
      "flowchart LR",
      "  A[Mensagem] --> B{Já vista?}",
      "## linha que parece seção, mas está no bloco",
      "  B -- sim --> C[Ignora]",
      "  B -- não --> D[Processa]",
      "```",
      "",
      "### Estrutura",
      "",
      "```svg",
      "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"320\" height=\"60\"><rect width=\"320\" height=\"60\" fill=\"#1a1a1a\"/><text x=\"10\" y=\"35\" fill=\"#eee\">fila → consumidor</text></svg>",
      "```",
      "",
      "### Comparação",
      "",
      "| Garantia | Efeito |",
      "| --- | --- |",
      "| pelo menos uma | pode duplicar |",
      "",
      "> Reentrega é normal: o consumidor é quem precisa ser idempotente.",
    ].join("\n");
    const lesson = sampleLesson({ explanation });
    const parsed = parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson));
    expect(parsed).toEqual({ ok: true, value: lesson });
    if (parsed.ok) expect(parsed.value.explanation).toContain("## linha que parece seção");
  });
});

describe("formato da aula em passos", () => {
  const md = formatLessonMarkdown(sampleLesson({ steps: sampleSteps() }));
  const messageOf = (text: string) => {
    const parsed = parseLessonMarkdown("03-filas", text);
    return parsed.ok ? null : parsed.error.message;
  };

  it("faz ida e volta sem perder nada, com palpite presente ou ausente", () => {
    const lesson = sampleLesson({ steps: sampleSteps() });
    expect(parseLessonMarkdown(lesson.id, md)).toEqual({ ok: true, value: lesson });
  });

  it("guarda o texto de cada passo no corpo, entre a abertura e o fechamento", () => {
    const [frontmatter = "", body = ""] = md.split("\n---\n");
    expect(frontmatter).not.toContain("A fila entrega de novo");
    expect(body.match(/^## .+$/gm)).toEqual(["## Explicação", "## Passo: aviso-perdido", "## Passo: chave", "## Exemplo"]);
  });

  it("recusa passo sem texto, fora de ordem ou que o frontmatter não declara", () => {
    expect(messageOf(md.replace("## Passo: chave", "### Passo: chave"))).toContain('Falta a seção "## Passo: chave"');
    expect(messageOf(md.replace("A chave dá ao consumidor a memória que falta à fila.", ""))).toContain('"## Passo: chave" está vazia');
    expect(messageOf(md.replace("## Passo: chave", "## Passo: outro"))).toContain('"## Passo: outro" não é aceita');
    const swapped = md.replace("## Passo: chave", "## X").replace("## Passo: aviso-perdido", "## Passo: chave").replace("## X", "## Passo: aviso-perdido");
    expect(messageOf(swapped)).toContain("nesta ordem");
    expect(messageOf(md.replace("## Exemplo", "## Passo: chave\n\nrepetido\n\n## Exemplo"))).toContain("nesta ordem");
  });

  it("recusa opções com o mesmo texto na pergunta de um passo", () => {
    const [first, ...rest] = sampleSteps();
    const [a, b, c] = first!.check.options;
    const repeated = { ...first!, check: { ...first!.check, options: [a!, { ...b!, text: a!.text }, c!] } };
    expect(messageOf(formatLessonMarkdown(sampleLesson({ steps: [repeated, ...rest] })))).toContain("mesmo texto");
  });

  it("recusa seção de passo em aula sem passos", () => {
    const plain = formatLessonMarkdown(sampleLesson());
    expect(messageOf(plain.replace("## Exemplo", "## Passo: chave\n\ntexto\n\n## Exemplo"))).toContain("não é aceita");
  });

  it("faz ida e volta com o segundo caso do cartão", () => {
    const [selection, text, other] = sampleCards();
    const lesson = sampleLesson({
      cards: [
        { ...selection!, variant: { prompt: "E num tópico?", options: ["Uma", "Várias"], rubric: { expectedOption: 2, criteria: ["Escolhe várias"] } } },
        { ...text!, variant: { prompt: "E num e-mail?", rubric: { criteria: ["Evita envio duplo"] } } },
        other!,
      ],
    });
    expect(parseLessonMarkdown(lesson.id, formatLessonMarkdown(lesson))).toEqual({ ok: true, value: lesson });
  });
});
