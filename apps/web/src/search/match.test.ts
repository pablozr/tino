import { expect, it } from "vitest";
import { matchItems } from "./match.ts";

const items = [
  { name: "Eleição de líder", detail: "Aula 3 de Sistemas distribuídos" },
  { name: "Sistemas distribuídos" },
  { name: "Subsistemas" },
];
const names = (query: string) => matchItems(items, query).map((item) => item.name);

it("acha sem acento, pelo começo das palavras e em qualquer ordem", () => {
  expect(names("lider elei")).toEqual(["Eleição de líder"]);
  expect(names("xyz")).toEqual([]);
});

it("põe quem casa pelo nome antes de quem casa pelo detalhe", () => {
  expect(names("sistemas")).toEqual(["Sistemas distribuídos", "Eleição de líder"]);
});
