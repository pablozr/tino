import type { Trail } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { TrailMap } from "./TrailMap.tsx";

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

/** Os nomes lidos, na ordem da tela: cada `aria-labelledby` vira as partes juntas, separadas por espaço. */
function names(markup: string): string[] {
  const parts = new Map([...markup.matchAll(/<text id="([^"]+)"[^>]*>([^<]*)<\/text>/g)].map((match) => [match[1], match[2]]));
  return [...markup.matchAll(/aria-labelledby="([^"]+)"/g)].map((match) => match[1]!.split(" ").map((id) => parts.get(id)).join(" "));
}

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
    expect(names(html)).toContain("backpressure, trancado");
  });

  it("diz o estado de cada no no nome lido", () => {
    expect(names(html)).toContain("rede, firme");
    expect(names(html)).toContain("latência, revisar");
    expect(names(html)).not.toContain("latência · revisar");
    expect(names(html)).toContain("fila, próximo passo");
  });

  it("o frágil que também é o próximo passo diz os dois estados", () => {
    const both = { ...trail, next: { lessonId: "01-intro", nodeId: "latencia" } };
    const draw = (language: "pt" | "en") =>
      names(
        renderToStaticMarkup(
          <LanguageContext.Provider value={language}>
            <TrailMap trail={both} hrefFor={() => "#/"} onLocked={() => {}} />
          </LanguageContext.Provider>,
        ),
      );
    expect(draw("pt")).toContain("latência, revisar, próximo passo");
    expect(draw("en")).toContain("latência, review, next step");
  });

  it("agrupa os nos de cada unidade com o titulo completo", () => {
    expect(names(html)).toContain("Unidade 1: Introdução, 1 de 2 firmes");
    expect(names(html)).toContain("Unidade 2: Filas, 0 de 2 firmes");
    // a faixa desenhada repete o nome do grupo e fica fora da leitura
    expect(html).toMatch(/<g aria-hidden="true"><title lang="pt-BR">Introdução<\/title>/);
    // o no da unidade 2 fica dentro do grupo da unidade 2
    expect(names(html).indexOf("fila, próximo passo")).toBeGreaterThan(names(html).indexOf("Unidade 2: Filas, 0 de 2 firmes"));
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
    expect(names(english)).toContain("Learning path for Sistemas distribuídos");
    expect(english).toContain("UNIT 1");
    expect(english).toContain("1 of 2");
    expect(english).toContain("Start");
    expect(names(english)).toContain("Unit 1: Introdução, 1 of 2 solid");
    expect(names(english)).toContain("backpressure, locked");
    expect(names(english)).toContain("rede, solid");
    expect(names(english)).toContain("latência, review");
    expect(english).toContain("latência · review");
    expect(names(english)).toContain("fila, next step");
    expect(english).not.toContain("UNIDADE");
    expect(english).not.toContain("Começar");
  });
});
