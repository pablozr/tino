// Card 397: espaços da lateral que o navegador de teste não mede; a medida no aplicativo está no PR.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// O vitest entrega o CSS vazio; o arquivo é lido do disco.
const css = readFileSync(new URL("./Sidebar.module.css", import.meta.url), "utf8");

/** Valor de uma propriedade da primeira regra da classe. */
function declared(name: string, property: string): string | undefined {
  const body = css.match(new RegExp(`^\\.${name} \\{([^}]*)\\}`, "m"))?.[1];
  return body?.match(new RegExp(`(?:^|[\\s;])${property}:\\s*([^;]+);`))?.[1];
}

/** Topo e base de um atalho de margem ou espaçamento, em px. */
function vertical(value: string | undefined): [number, number] {
  const parts = (value ?? "").split(" ").map((part) => Number.parseFloat(part));
  return [parts[0] ?? Number.NaN, parts[2] ?? parts[0] ?? Number.NaN];
}

describe("espaços da lateral", () => {
  it("o contorno do título dos estudos abraça o texto: o espaço acima fica fora dele", () => {
    const [top, bottom] = vertical(declared("section", "padding"));
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(2);
    expect(Number.parseFloat(declared("section", "margin-top") ?? "")).toBeGreaterThanOrEqual(8);
  });

  it("o aviso de reconexão não encosta no que vem acima", () => {
    expect(vertical(declared("offline", "margin"))[0]).toBeGreaterThanOrEqual(8);
  });
});
