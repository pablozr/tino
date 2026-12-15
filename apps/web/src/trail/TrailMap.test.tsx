import type { Trail } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { spokenLabel, TrailMap } from "./TrailMap.tsx";

const trail: Trail = {
  courseId: "sd",
  title: "Sistemas distribuídos",
  mapped: "full",
  next: { lessonId: "02-filas", nodeId: "fila" },
  units: [
    {
      lessonId: "01-intro",
      title: "Introdução",
      written: true,
      nodes: [
        { id: "rede", label: "rede", state: "firme", requires: [], lessonOnly: false },
        { id: "latencia", label: "latência", state: "fragil", requires: ["rede"], lessonOnly: false },
      ],
    },
    {
      lessonId: "02-filas",
      title: "Filas",
      written: true,
      nodes: [
        { id: "fila", label: "fila", state: "liberado", requires: ["rede"], lessonOnly: false },
        { id: "backpressure", label: "backpressure", state: "trancado", requires: ["fila"], lessonOnly: false },
      ],
    },
  ],
};

const html = renderToStaticMarkup(
  <TrailMap trail={trail} hrefFor={(node, unit) => `#/aula/sd/${unit.lessonId}?n=${node.id}`} onLocked={() => {}} />,
);

describe("TrailMap", () => {
  it("mostra faixas, rotulos e o balao do proximo passo", () => {
    expect(html).toContain("UNIDADE 1");
    expect(html).toContain("Filas");
    expect(html).toContain("1 de 2");
    expect(html).toContain("latência · revisar");
    expect(html).toContain("Começar");
  });

  it("liga os nos abertos e deixa o trancado sem link", () => {
    expect(html).toContain('href="#/aula/sd/02-filas?n=fila"');
    expect(html).not.toContain("n=backpressure");
    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="backpressure, trancado"');
  });

  it("diz o estado de cada no no nome lido", () => {
    expect(html).toContain('aria-label="rede, firme"');
    expect(html).toContain('aria-label="latência, revisar"');
    expect(html).not.toContain('aria-label="latência · revisar"');
    expect(html).toContain('aria-label="fila, próximo passo"');
  });

  it("o frágil que também é o próximo passo diz os dois estados", () => {
    expect(spokenLabel("latência", "fragil", true)).toBe("latência, revisar, próximo passo");
    expect(spokenLabel("fila", "liberado", true)).toBe("fila, próximo passo");
  });

  it("agrupa os nos de cada unidade com o titulo completo", () => {
    expect(html).toContain('role="group" aria-label="Unidade 1: Introdução, 1 de 2 firmes"');
    expect(html).toContain('role="group" aria-label="Unidade 2: Filas, 0 de 2 firmes"');
    // a faixa desenhada repete o nome do grupo e fica fora da leitura
    expect(html).toMatch(/aria-label="Unidade 1: [^"]*"><g aria-hidden="true"><title>Introdução<\/title>/);
    // o no da unidade 2 fica dentro do grupo da unidade 2
    expect(html.indexOf('aria-label="fila, próximo passo"')).toBeGreaterThan(html.indexOf("Unidade 2: Filas"));
  });

  it("escreve o rotulo trancado com contraste de texto", () => {
    expect(html).not.toContain("--icon-tertiary");
    expect(html).toContain("fill:var(--text-secondary)");
  });

  it("desenha um anel de foco por no, fora do halo do proximo passo", () => {
    expect(html.match(/r="33"/g)).toHaveLength(3);
    expect(html.match(/r="47"/g)).toHaveLength(1);
  });

  it("em inglês, traduz o mapa, as unidades, o balão e o nome lido", () => {
    const english = renderToStaticMarkup(
      <LanguageContext.Provider value="en">
        <TrailMap trail={trail} hrefFor={(node, unit) => `#/aula/sd/${unit.lessonId}?n=${node.id}`} onLocked={() => {}} />
      </LanguageContext.Provider>,
    );
    expect(english).toContain('aria-label="Learning path for Sistemas distribuídos"');
    expect(english).toContain("UNIT 1");
    expect(english).toContain("1 of 2");
    expect(english).toContain("Start");
    expect(english).toContain('aria-label="Unit 1: Introdução, 1 of 2 solid"');
    expect(english).toContain('aria-label="backpressure, locked"');
    expect(english).toContain('aria-label="rede, solid"');
    expect(english).toContain('aria-label="latência, review"');
    expect(english).toContain("latência · review");
    expect(english).toContain('aria-label="fila, next step"');
    expect(spokenLabel("latência", "fragil", true, "en")).toBe("latência, review, next step");
    expect(english).not.toContain("UNIDADE");
    expect(english).not.toContain("Começar");
  });
});
