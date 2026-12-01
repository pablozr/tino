import type { CriterionResult } from "@tino/core";
import { describe, expect, it } from "vitest";
import { markEvidence } from "./evidence.ts";

function criterion(evidence: string, verdict: CriterionResult["verdict"] = "atendido"): CriterionResult {
  return { criterion: "c", verdict, evidence, justification: "j" };
}

describe("markEvidence", () => {
  it("marca dois trechos em ordem com o índice do critério", () => {
    const segments = markEvidence("Porque a fila repete, então grava a chave.", [criterion("grava a chave"), criterion("a fila repete")]);
    expect(segments).toEqual([
      { text: "Porque ", criterion: null },
      { text: "a fila repete", criterion: 1 },
      { text: ", então ", criterion: null },
      { text: "grava a chave", criterion: 0 },
      { text: ".", criterion: null },
    ]);
  });

  it("tolera espaços e quebras de linha diferentes", () => {
    const segments = markEvidence("a fila\n  repete tudo", [criterion("a fila repete")]);
    expect(segments[0]).toEqual({ text: "a fila\n  repete", criterion: 0 });
  });

  it("não marca evidência ausente ou fora da resposta", () => {
    expect(markEvidence("texto", [criterion("", "nao_atendido"), criterion("outro")])).toEqual([{ text: "texto", criterion: null }]);
  });

  it("com a mesma evidência em dois critérios, marca só o primeiro", () => {
    const segments = markEvidence("resposta inteira", [criterion("resposta inteira"), criterion("resposta inteira")]);
    expect(segments).toEqual([{ text: "resposta inteira", criterion: 0 }]);
  });
});
