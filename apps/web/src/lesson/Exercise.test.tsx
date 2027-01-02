import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Assessment, EnginesResponse, SubmitExerciseResponse } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { Exercise } from "./Exercise.tsx";

function render(exercise: Parameters<typeof Exercise>[0]["exercise"], result: SubmitExerciseResponse | null = null, language: "pt" | "en" = "pt", engines?: EnginesResponse["engines"]) {
  const client = new QueryClient();
  if (engines) client.setQueryData(queryKeys.engines, { engines });
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>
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

  it("mostra como código o que vem entre crases na pergunta e nas opções", () => {
    const html = render({ ...decidir, prompt: "E o `GET /faturas`?", options: ["`403`", "B"] });
    expect(html).toMatch(/<code[^>]*>GET \/faturas<\/code>/);
    expect(html).toMatch(/<code[^>]*>403<\/code>/);
    expect(html).not.toContain("`");
  });

  it("dá espaço de mais de uma linha para explicar a escolha", () => {
    const html = render(decidir);
    expect(html).toMatch(/<textarea[^>]*rows="3"/);
    expect(html).not.toContain('type="text"');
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

  it("com a correção pendente mostra o resultado pendente, sem pergunta, e deixa tentar de novo", () => {
    const html = render(decidir, { assessment: { ...graded, status: "pendente", score: null, criteria: [], gradedBy: null, gradedAt: null }, rubric });
    expect(html).toContain("Correção pendente");
    expect(html).not.toContain("Pular e ver a correção");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("Entre na sua conta do Claude Code");
  });

  it("correção pendente por falta de login mostra os passos do Claude Code e o botão de tentar de novo (card 395)", () => {
    const pending = { assessment: { ...graded, status: "pendente" as const, score: null, criteria: [], gradedBy: null, gradedAt: null }, rubric, gradingError: "auth" as const };
    for (const language of ["pt", "en"] as const) {
      const html = render({ kind: "explicar", prompt: "Explique." }, pending, language).replaceAll("&#x27;", "'");
      expect(html).toContain(language === "pt" ? "Entre na sua conta do Claude Code para continuar." : "Sign in to your Claude Code account to continue.");
      expect(html).toContain("<code>claude auth login</code>");
      expect(html).toContain(language === "pt" ? "Copiar o comando" : "Copy the command");
      expect(html).toContain(language === "pt" ? "instale o Claude Code: no PowerShell, execute" : "install Claude Code: in PowerShell, run");
      expect(html).toContain(language === "pt" ? "Tentar de novo" : "Try again");
      expect(html).toContain(language === "pt" ? "A correção não terminou." : "Grading didn't finish.");
    }
  });

  it("pendente depois de recarregar, sem motivo salvo, ainda mostra os passos se o catálogo diz que falta login (card 395)", () => {
    const result = { assessment: { ...graded, status: "pendente" as const, score: null, criteria: [], gradedBy: null, gradedAt: null }, rubric };
    const html = render({ kind: "explicar", prompt: "Explique." }, result, "pt", [
      { id: "claude", name: "Claude", status: "available", loginStatus: "not_logged_in", models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] },
    ]);
    expect(html).toContain("Entre na sua conta do Claude Code para continuar.");
    expect(html).toContain("Tentar de novo");
    const ok = render({ kind: "explicar", prompt: "Explique." }, result, "pt", [
      { id: "claude", name: "Claude", status: "available", loginStatus: "logged_in", models: [{ id: "claude-sonnet-5-5", efforts: ["default"] }] },
    ]);
    expect(ok).not.toContain("Entre na sua conta do Claude Code");
    expect(ok).toContain("Tentar de novo");
  });

  it("pergunta sobre o raciocínio sem veredito diz o que falta e deixa tentar de novo (card 395)", () => {
    const reply = { text: "gravo a chave", answeredAt: "2026-01-01T10:01:00.000Z", verdict: null };
    const result = { assessment: { ...graded, followUp: { steps, question, reply } }, rubric, gradingError: "auth" as const };
    const html = render(decidir, result);
    expect(html).toContain("sem veredito do avaliador");
    expect(html).toContain("Entre na sua conta do Claude Code");
    expect(html).toContain("claude auth login");
    expect(html).toContain("Tentar de novo");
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
    expect(answered).toContain("Graded · you picked the wrong option; the explanation is partly right");
    expect(answered).toContain("graded by a separate grader");
    expect(answered).not.toContain("Resposta esperada");
  });
});

describe("Exercise: sem explicação", () => {
  const blank = { ...graded, answer: { option: 1, text: "" }, criteria: [], gradedBy: { by: "core" as const } };
  const right = { chosen: 1, expected: 1, correct: true };
  const { answerLabel: _, ...noLabel } = decidir;

  it("sem answerLabel, a opção certa não vira nota: o resultado diz que faltou a explicação", () => {
    const html = render(noLabel, { assessment: { ...blank, score: 100, option: right }, rubric });
    expect(html).toContain("Opção certa, sem explicação");
    expect(html).toContain("explicação não dada: sem nota");
    expect(html).toContain("conferido pelo app");
    expect(html).not.toMatch(/\b100\b/);
    expect(html).not.toContain("média");
    expect(html).not.toContain('type="text"');
    const en = render(noLabel, { assessment: { ...blank, score: 100, option: right }, rubric }, "en");
    expect(en).toContain("Correct option, no explanation");
    expect(en).toContain("no explanation given: not graded");
    expect(en).not.toMatch(/\b100\b/);
  });

  it("quando a explicação vale nota, o zero dela aparece na conta", () => {
    const html = render(decidir, { assessment: { ...blank, score: 50, option: right }, rubric });
    expect(html).toContain("explicação não dada: 0");
    expect(html).toContain("média 50");
  });

  it("opção errada já zera: só diz que não há explicação", () => {
    const html = render(noLabel, { assessment: { ...blank, score: 0, option: { chosen: 2, expected: 1, correct: false } }, rubric });
    expect(html).toContain("você errou a opção; sem explicação");
    expect(html).not.toContain("explicação não dada");
  });

  it("exercício só de texto em branco", () => {
    const html = render({ kind: "explicar", prompt: "Explique." }, { assessment: { ...blank, answer: { text: "" }, score: 0, option: null }, rubric: { criteria: ["c"] } });
    expect(html).toContain("Corrigida · sem explicação");
    expect(html).toContain("explicação não dada: 0");
    expect(html).not.toContain("média");
  });
});

describe("Exercise: por que é assim", () => {
  const why = { ...rubric, explanation: "A fila **repete**." };

  it("depois da correção mostra a explicação em Markdown, uma vez, fora da resposta recolhida", () => {
    const html = render(decidir, { assessment: graded, rubric: why });
    expect(html).toContain("Por que é assim");
    expect(html.match(/<strong>repete<\/strong>/g)).toHaveLength(1);
    expect(html.indexOf("<strong>repete</strong>")).toBeLessThan(html.indexOf("<details"));
    expect(render(decidir, { assessment: graded, rubric: why }, "en")).toContain("Why it works this way");
  });

  it("não aparece sem correção, com pergunta aberta ou com correção pendente", () => {
    const pending = { ...graded, status: "pendente" as const, score: null, criteria: [], gradedBy: null, gradedAt: null };
    for (const result of [null, { assessment: { ...graded, followUp: { steps, question } }, rubric: why }, { assessment: pending, rubric: why }]) {
      const html = render(decidir, result);
      expect(html).not.toContain("Por que é assim");
      expect(html).not.toContain("repete</strong>");
    }
  });

  it("sem explicação não aparece nada", () => {
    expect(render(decidir, { assessment: graded, rubric: { expectedOption: 1, criteria: ["c"] } })).not.toContain("Por que é assim");
  });

  it("sem opção esperada e com critérios já corrigidos, não sobra “Resposta esperada” vazia", () => {
    const html = render({ kind: "explicar", prompt: "Explique." }, { assessment: { ...graded, option: null }, rubric: { criteria: ["c"], explanation: "Porque sim." } });
    expect(html).toContain("Por que é assim");
    expect(html).not.toContain("Resposta esperada");
  });
});
