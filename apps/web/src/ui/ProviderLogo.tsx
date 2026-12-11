import sparkSvg from "./brand/claude-spark-clay.svg?raw";
import blossomSvg from "./brand/openai-blossom-white.svg?raw";

/** O traço `d` do único <path> de um SVG oficial, lido sem alteração (ver brand/FONTES.md). */
export function brandPath(svg: string): string {
  const match = / d="([^"]+)"/.exec(svg);
  if (!match?.[1]) throw new Error("SVG de marca sem <path d>");
  return match[1];
}

const viewBoxOf = (svg: string) => /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 16 16";

const logos = {
  claude: { d: brandPath(sparkSvg), viewBox: viewBoxOf(sparkSvg), fill: "#D97757" },
  codex: { d: brandPath(blossomSvg), viewBox: viewBoxOf(blossomSvg), fill: "currentColor" },
} as const;

/**
 * Marca do provedor ao lado do nome dele. Decorativa: o nome sempre aparece em texto, então o leitor de tela
 * não ouve a marca. A flor da OpenAI usa `currentColor` para ficar branca no tema escuro e seguir o alto contraste.
 */
export function ProviderLogo({ provider, className }: { provider: keyof typeof logos; className?: string }) {
  const logo = logos[provider];
  return (
    <svg viewBox={logo.viewBox} width="16" height="16" aria-hidden="true" focusable="false" className={className} data-logo={provider}>
      <path d={logo.d} fill={logo.fill} />
    </svg>
  );
}
