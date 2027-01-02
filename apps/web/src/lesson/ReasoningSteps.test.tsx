import type { FollowUp } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReasoningSteps } from "./ReasoningSteps.tsx";

const base: FollowUp = {
  steps: [{ quote: "a fila entrega uma vez" }, { quote: "então não precisa de chave", gap: "a fila pode repetir" }],
  question: "E se a fila repetir a mensagem?",
};

function reply(verdict: "fechou" | "ainda_nao" | null): FollowUp {
  return { ...base, reply: { text: "gravo a chave", answeredAt: "2026-01-01T10:00:00.000Z", verdict } };
}

describe("ReasoningSteps", () => {
  it("lista os passos e aponta o que não se sustenta", () => {
    const html = renderToStaticMarkup(<ReasoningSteps followUp={base} />);
    expect(html).toContain("Seu raciocínio");
    expect(html).toContain("a fila entrega uma vez");
    expect(html).toContain("não se sustenta: a fila pode repetir");
  });

  // O avaliador só aponta onde o raciocínio falha; um passo sem apontamento não foi conferido como certo.
  it("não aprova o passo que o avaliador só citou", () => {
    expect(renderToStaticMarkup(<ReasoningSteps followUp={base} />)).toMatch(/a fila entrega uma vez<\/q>\s*<\/li>/);
  });

  it("mostra a segunda resposta com o veredito", () => {
    expect(renderToStaticMarkup(<ReasoningSteps followUp={reply("fechou")} />)).toContain("fechou o buraco");
    expect(renderToStaticMarkup(<ReasoningSteps followUp={reply("ainda_nao")} />)).toContain("ainda não fechou");
    const html = renderToStaticMarkup(<ReasoningSteps followUp={reply(null)} />);
    expect(html).toContain("Sua segunda resposta");
    expect(html).toContain("sem veredito do avaliador");
    expect(html).toContain("A nota considera só a primeira resposta.");
  });

  it("mostra o motivo do veredito quando ele acabou de chegar", () => {
    const html = renderToStaticMarkup(<ReasoningSteps followUp={reply("ainda_nao")} reason="Não diz o que fazer com a repetição." />);
    expect(html).toContain("Não diz o que fazer com a repetição.");
  });

  it("avisa quando a pergunta foi pulada", () => {
    const html = renderToStaticMarkup(<ReasoningSteps followUp={{ ...base, skipped: true }} />);
    expect(html).toContain("Você pulou a pergunta: E se a fila repetir a mensagem?");
    expect(html).not.toContain("A nota considera");
  });
});
