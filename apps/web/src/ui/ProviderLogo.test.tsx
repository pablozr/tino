import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import sparkSvg from "./brand/claude-spark-clay.svg?raw";
import blossomSvg from "./brand/openai-blossom-white.svg?raw";
import { brandPath, ProviderLogo } from "./ProviderLogo.tsx";

describe("ProviderLogo", () => {
  it("desenha exatamente o traço dos arquivos oficiais, que têm um só desenho", () => {
    for (const svg of [sparkSvg, blossomSvg]) expect(svg.match(/<path /g)).toHaveLength(1);
    const claude = renderToStaticMarkup(<ProviderLogo provider="claude" />);
    const codex = renderToStaticMarkup(<ProviderLogo provider="codex" />);
    expect(claude).toContain(`d="${brandPath(sparkSvg)}"`);
    expect(claude).toContain('viewBox="0 0 94 94"');
    expect(codex).toContain(`d="${brandPath(blossomSvg)}"`);
    expect(codex).toContain('viewBox="0 0 721 721"');
  });

  it("mantém as cores permitidas e fica fora do leitor de tela", () => {
    expect(renderToStaticMarkup(<ProviderLogo provider="claude" />)).toContain('fill="#D97757"');
    const codex = renderToStaticMarkup(<ProviderLogo provider="codex" />);
    expect(codex).toContain('fill="currentColor"');
    expect(codex).toContain('aria-hidden="true"');
    expect(codex).not.toContain("style=");
  });

  it("recusa um SVG sem traço", () => {
    expect(() => brandPath("<svg></svg>")).toThrow();
  });
});
