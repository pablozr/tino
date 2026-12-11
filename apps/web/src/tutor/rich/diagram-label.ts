// Nome acessível de diagramas e ilustrações a partir do que o próprio conteúdo já traz.
// Desenhados como <img>, eles perdem o <title>/<desc> interno: o leitor de tela só ouve o alt.

function clean(text: string | undefined): string | undefined {
  const value = text
    ?.replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return value ? value : undefined;
}

function join(title: string | undefined, description: string | undefined): string | undefined {
  if (title && description && title !== description) return `${title}. ${description}`;
  return title ?? description;
}

/** Título e descrição do mermaid: accTitle, accDescr (linha ou bloco), title na linha ou no frontmatter. */
export function mermaidText(source: string): string | undefined {
  const accTitle = /^\s*accTitle\s*:\s*(.+)$/m.exec(source)?.[1];
  const accDescr = /^\s*accDescr\s*:\s*(.+)$/m.exec(source)?.[1] ?? /^\s*accDescr\s*\{([^}]*)\}/m.exec(source)?.[1];
  const frontmatter = /^\s*---\s*\n([\s\S]*?)\n\s*---/.exec(source)?.[1];
  const title =
    accTitle ??
    (frontmatter ? /^\s*title\s*:\s*(.+)$/m.exec(frontmatter)?.[1]?.replace(/^(["'])(.*)\1$/, "$2") : undefined) ??
    /^\s*(?:pie\s+)?title\s+(.+)$/m.exec(source)?.[1];
  return join(clean(title), clean(accDescr));
}

/** Título e descrição do svg: aria-label da raiz, ou <title> e <desc> logo no começo (os de dentro das formas são dicas, não o nome). */
export function svgText(svg: string): string | undefined {
  const root = /^\s*<svg\b[^>]*>/.exec(svg);
  if (!root) return undefined;
  const label = /\baria-label\s*=\s*"([^"]*)"/.exec(root[0])?.[1] ?? /\baria-label\s*=\s*'([^']*)'/.exec(root[0])?.[1];
  const head: Record<string, string> = {};
  const child = /\s*<(title|desc)\b[^>]*>([\s\S]*?)<\/\1>/y;
  child.lastIndex = root[0].length;
  for (let match = child.exec(svg); match; match = child.exec(svg)) head[match[1] as string] ??= match[2] as string;
  return join(clean(label ?? head.title), clean(head.desc));
}

/** "Diagrama: Fluxo da escrita. O líder grava e copia." ou só "Diagrama" sem texto. */
export function diagramAlt(kind: "Diagrama" | "Ilustração", text: string | undefined): string {
  return text ? `${kind}: ${text}` : kind;
}
