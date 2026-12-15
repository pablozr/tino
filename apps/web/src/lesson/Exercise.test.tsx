import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Assessment, SubmitExerciseResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { Exercise } from "./Exercise.tsx";

function render(exercise: Parameters<typeof Exercise>[0]["exercise"], result: SubmitExerciseResponse | null = null, language: "pt" | "en" = "pt") {
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={new QueryClient()}>
        <Exercise courseId="sd" lessonId="02-filas" exercise={exercise} result={result} />
      </QueryClientProvider>
    </LanguageContext>,
  );
}

const decidir: Parameters<typeof Exercise>[0]["exercise"] = { kind: "decidir", prompt: "O que fazer?", options: ["A", "B"], answerLabel: "Por quê" };

const graded: Assessment = {
  id: "sd/02#exercise@2026-01-01T10:00:00.000Z",
  item: { target: "exercise", courseId: "sd", lessonId: "02-filas" },
  answer: { option: 2, text: "porque a fila entrega uma vez" },
  answeredAt: "2026-01-01T10:00:00.000Z",
  elapsedMs: 1000,
  status: "corrigida",
  score: 50,
  option: { chosen: 2, expected: 1, correct: false },
  criteria: [{ criterion: "Fala da repetição", verdict: "parcial", evidence: "entrega uma vez", justification: "Falta a repetição." }],
  gradedBy: { by: "grader", model: "m", runId: "r" },
  gradedAt: "2026-01-01T10:00:05.000Z",
};

const rubric = { expectedOption: 1, criteria: ["Fala da repetição"], explanation: "A fila repete." };
const steps = [{ quote: "a fila entrega uma vez", gap: "a fila pode repetir" }];
const question = "E se a fila repetir a mensagem?";

describe("Exercise", () => {
  it("colore o código do contexto do exercício", () => {
    const html = render({ kind: "decidir", prompt: "O que fazer?", context: "```ts\nconst a = 1;\n```", options: ["A", "B"], answerLabel: "Por quê" });
    expect(html).toContain("hljs-keyword");
  });

  it("anuncia o número de cada opção como atalho, fora do nome lido", () => {
    const html = render(decidir);
    expect(html).toMatch(/role="radio"[^>]*aria-keyshortcuts="1"/);
    expect(html).toMatch(/role="radio"[^>]*aria-keyshortcuts="2"/);
    expect(html).toContain('<kbd class="');
    expect(html).not.toMatch(/<kbd class="[^"]*">1<\/kbd>/);
  });

  it("mostra as opções numeradas, o campo de justificativa e os botões de certeza, sem nota nem régua", () => {
    const html = render({ kind: "decidir", prompt: "O que fazer?", options: ["A", "B"], answerLabel: "Por quê" });
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain("<kbd");
    expect(html).toContain("Por quê");
    expect(html).toContain("Chutando");
    expect(html).toContain("Acho que sei");
    expect(html).toContain("Tenho certeza");
    expect(html).not.toContain("Enviar resposta");
    expect(html).not.toContain("Nesta fase não há nota");
    expect(html).not.toContain("Nota:");
    expect(html).not.toContain("Resposta esperada");
  });

  it("com a pergunta em aberto mostra só a pergunta, sem nota, régua nem botões de certeza", () => {
    const html = render(decidir, { assessment: { ...graded, followUp: { steps, question } }, rubric });
    expect(html).toContain(question);
    expect(html).toContain("Pular e ver a correção");
    expect(html).not.toContain('aria-label="Nota"');
    expect(html).not.toContain("Resposta esperada");
    expect(html).not.toContain("Chutando");
  });

  it("com a pergunta respondida mostra o raciocínio, a nota e a régua", () => {
    const reply = { text: "gravo a chave", answeredAt: "2026-01-01T10:01:00.000Z", verdict: "fechou" as const };
    const html = render(decidir, { assessment: { ...graded, followUp: { steps, question, reply } }, rubric });
    expect(html).toContain("Seu raciocínio");
    expect(html).toContain("não se sustenta");
    expect(html).toContain("fechou o buraco");
    expect(html).toContain('aria-label="Nota"');
    expect(html).toContain("Resposta esperada");
  });

  it("com a correção pendente mostra o resultado pendente, sem pergunta", () => {
    const html = render(decidir, { assessment: { ...graded, status: "pendente", score: null, criteria: [], gradedBy: null, gradedAt: null }, rubric });
    expect(html).toContain("Correção pendente");
    expect(html).not.toContain("Pular e ver a correção");
  });

  it("usa um textarea quando não há opções", () => {
    const html = render({ kind: "explicar", prompt: "Explique." });
    expect(html).toContain("<textarea");
    expect(html).not.toContain("radiogroup");
  });

  it("só uma opção fica no Tab: as setas movem dentro do grupo", () => {
    const html = render(decidir);
    expect(html.match(/role="radio"[^>]*tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/role="radio"[^>]*tabindex="-1"/g)).toHaveLength(1);
  });

  it("em inglês mostra tipo, opções, certeza, resposta esperada e nota em inglês", () => {
    const html = render(decidir, null, "en");
    expect(html).toContain('aria-label="Exercise"');
    expect(html).toContain("Decide");
    expect(html).toContain('aria-label="Options"');
    expect(html).toContain("Guessing");
    expect(html).toContain("I think I know");
    expect(html).not.toContain("Chutando");

    const answered = render(decidir, { assessment: graded, rubric }, "en");
    expect(answered).toContain("Expected answer");
    expect(answered).toContain("Your choice");
    expect(answered).toContain("Graded · wrong option, text 50");
    expect(answered).toContain("graded by a separate grader");
    expect(answered).not.toContain("Resposta esperada");
  });
});
