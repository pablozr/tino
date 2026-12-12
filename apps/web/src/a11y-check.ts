// Checagem automática de acessibilidade (axe-core) para os testes DOM (cards 254, 255 e 257).
// Só os arquivos *.dom.test.tsx importam este módulo; o app não o usa.
import axe from "axe-core";
import { expect, vi } from "vitest";

/**
 * O happy-dom não desenha em canvas, e sem ele o axe pula a regra label-content-name-mismatch com erro (card 255).
 * O tino não usa fonte de ícones (os ícones são SVG), então o contexto fictício responde que todo caractere tem
 * desenho e largura própria: nenhum texto vira ícone e a regra roda.
 */
export function installFakeCanvas() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(fakeCanvasContext as never);
}

function fakeCanvasContext(this: HTMLCanvasElement) {
  return {
    canvas: this,
    font: "",
    textAlign: "left",
    textBaseline: "top",
    measureText: (text: string) => ({ width: text.length * 16 }),
    fillText: () => {},
    clearRect: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.ceil(w) * Math.ceil(h) * 4).fill(255),
    }),
  };
}

/**
 * Roda o axe na página e devolve as violações sérias e críticas. Sem o CSS (o teste não carrega os módulos de
 * estilo), as regras que comparam cores não podem medir nada: o contraste do texto e o link dentro de um bloco de
 * texto (que precisa de cor ou sublinhado para se destacar; sem CSS a regra dá erro, card 257). As duas seguem
 * garantidas pelos tokens do DESIGN.md e pela revisão visual dos prints. `minPasses` impede que uma tela vazia passe sem que o axe tenha avaliado regras de verdade.
 */
export async function axeSerious(scene: string, minPasses = 20) {
  const result = await axe.run(document, {
    rules: { "color-contrast": { enabled: false }, "link-in-text-block": { enabled: false } },
  });
  expect(result.passes.length).toBeGreaterThan(minPasses);
  // Nenhuma regra pode ter sido pulada por erro do ambiente de teste (card 255).
  const skipped = result.incomplete.filter((v) =>
    v.nodes.some((n) => [...n.any, ...n.all, ...n.none].some((c) => c.id === "error-occurred")),
  );
  expect(skipped.map((v) => v.id)).toEqual([]);
  const minor = result.violations.filter((v) => v.impact === "minor" || v.impact === "moderate");
  for (const v of minor) console.info(`[axe ${scene}] ${v.impact}: ${v.id} (${v.nodes.length}) ${v.help}`);
  for (const v of result.incomplete) console.info(`[axe ${scene}] a revisar: ${v.id} ${v.help}`);
  return result.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.impact}: ${v.id}: ${v.help} -> ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}
