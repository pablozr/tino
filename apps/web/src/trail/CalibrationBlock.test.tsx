import type { Calibration, TrailUnit } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { CalibrationBlock } from "./CalibrationBlock.tsx";

const units: TrailUnit[] = [
  {
    lessonId: "03-filas",
    title: "Filas e reentrega",
    written: true,
    nodes: [{ id: "idempotencia", label: "Idempotência", state: "fragil", requires: [], lessonOnly: false }],
  },
];

const calibration: Calibration = {
  levels: [
    { confidence: "certeza", graded: 4, right: 1 },
    { confidence: "acho", graded: 2, right: 1 },
    { confidence: "chute", graded: 0, right: 0 },
  ],
  overconfident: [
    { concept: "idempotencia", count: 2 },
    { concept: "fila", count: 1 },
  ],
};

describe("CalibrationBlock", () => {
  it("mostra o percentual e a contagem de cada nível", () => {
    const html = renderToStaticMarkup(<CalibrationBlock calibration={calibration} units={units} />);
    expect(html).toContain("Tenho certeza");
    expect(html).toContain("25% (1 de 4)");
    expect(html).toContain("Acho que sei");
    expect(html).toContain("50% (1 de 2)");
  });

  it("esconde o nível sem resposta corrigida", () => {
    const html = renderToStaticMarkup(<CalibrationBlock calibration={calibration} units={units} />);
    expect(html).not.toContain("Chutando");
  });

  it("usa o rótulo do nó e cai na chave do conceito", () => {
    const html = renderToStaticMarkup(<CalibrationBlock calibration={calibration} units={units} />);
    expect(html).toContain("Tinha certeza e errou");
    expect(html).toContain("Idempotência");
    expect(html).toContain(">fila<");
  });

  it("escreve 1 vez no singular e n vezes no plural", () => {
    const html = renderToStaticMarkup(<CalibrationBlock calibration={calibration} units={units} />);
    expect(html).toContain("2 vezes");
    expect(html).toContain("1 vez<");
  });

  it("omite a lista de excesso de confiança quando vazia", () => {
    const html = renderToStaticMarkup(
      <CalibrationBlock calibration={{ ...calibration, overconfident: [] }} units={units} />,
    );
    expect(html).not.toContain("Tinha certeza e errou");
  });

  it("nao renderiza nada com todos os níveis zerados", () => {
    const empty: Calibration = {
      levels: calibration.levels.map((level) => ({ ...level, graded: 0, right: 0 })),
      overconfident: [],
    };
    expect(renderToStaticMarkup(<CalibrationBlock calibration={empty} units={units} />)).toBe("");
  });

  it("em inglês, traduz título, níveis, taxa, contagem e excesso de confiança", () => {
    const html = renderToStaticMarkup(
      <LanguageContext.Provider value="en">
        <CalibrationBlock calibration={calibration} units={units} />
      </LanguageContext.Provider>,
    );
    expect(html).toContain("Confidence x accuracy");
    expect(html).toContain("last 60 days");
    expect(html).toContain("I&#x27;m sure");
    expect(html).toContain("25% correct (1 of 4)");
    expect(html).toContain("I think I know");
    expect(html).toContain("Sure and wrong");
    expect(html).toContain("2 times");
    expect(html).toContain("1 time<");
    expect(html).not.toContain("Tenho certeza");
  });
});
