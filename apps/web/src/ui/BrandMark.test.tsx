import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import microSvg from "./brand/tino-retoma-micro.svg?raw";
import { BrandMark } from "./BrandMark.tsx";

const pathsOf = (svg: string) => [...svg.matchAll(/<path [^>]*\sd="([^"]+)"/g)].map((match) => match[1]);

describe("BrandMark (card 278)", () => {
  it("desenha os mesmos traços do arquivo da marca para 16 px", () => {
    const html = renderToStaticMarkup(<BrandMark />);
    expect(pathsOf(html)).toEqual(pathsOf(microSvg));
    expect(html).toContain('viewBox="0 0 160 160"');
    expect(html).toContain('width="16"');
  });

  it("fica fora do leitor de tela e sem atributo style, que a CSP descartaria", () => {
    const html = renderToStaticMarkup(<BrandMark />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(html).not.toContain("style=");
    expect(html).not.toContain("<title");
  });

  it("cada cópia tem ids de degradê próprios, para não pintar com o degradê da outra", () => {
    const html = renderToStaticMarkup(
      <>
        <BrandMark />
        <BrandMark />
      </>,
    );
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(html).toContain(`url(#${id})`);
  });
});
