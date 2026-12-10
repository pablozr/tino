import type { Components } from "react-markdown";
import { Callout } from "./Callout.tsx";
import { MermaidBlock } from "./MermaidBlock.tsx";
import { RichCard } from "./RichCard.tsx";
import { SvgBlock } from "./SvgBlock.tsx";
import styles from "./rich.module.css";

export function chatComponents(source: string, live: boolean): Components {
  return {
    table: ({ node, children }) => (
      <RichCard title="Tabela" icon="board" copyText={source.slice(node?.position?.start.offset, node?.position?.end.offset)}>
        <div className={styles.tableWrap}>
          <table>{children}</table>
        </div>
      </RichCard>
    ),
    blockquote: ({ children }) => <Callout>{children}</Callout>,
    pre: ({ node, children }) => {
      const code = node?.children[0];
      if (code?.type !== "element" || code.tagName !== "code") return <pre>{children}</pre>;
      const language = String(code.properties.className ?? "");
      const text = textOf(code.children);
      const kind = language.includes("language-mermaid") ? "mermaid" : language.includes("language-svg") ? "svg" : null;
      if (!kind) return <pre>{children}</pre>;
      if (live) {
        return (
          <RichCard title={kind === "mermaid" ? "Diagrama" : "Ilustração"} icon="board" copyText={text}>
            <p className={styles.waiting}>Desenhando…</p>
          </RichCard>
        );
      }
      return kind === "mermaid" ? <MermaidBlock source={text} /> : <SvgBlock source={text} />;
    },
  };
}

// Com o código colorido o <code> traz <span>s; o texto do diagrama é a soma de todos eles.
type HastNode = { type: string; value?: string; children?: HastNode[] };
function textOf(nodes: HastNode[]): string {
  return nodes.map((child) => (child.type === "text" ? (child.value ?? "") : textOf(child.children ?? []))).join("");
}
