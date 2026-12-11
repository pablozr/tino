import type { Components } from "react-markdown";
import { Callout } from "./Callout.tsx";
import { CodeBlock, codeLanguage } from "./CodeBlock.tsx";
import { MermaidBlock } from "./MermaidBlock.tsx";
import { RichCard } from "./RichCard.tsx";
import { SvgBlock } from "./SvgBlock.tsx";
import styles from "./rich.module.css";

type HastNode = { type: string; value?: string; children?: HastNode[] };

// Texto puro do bloco, inclusive dentro dos spans do realce de sintaxe.
function textOf(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

export function chatComponents(source: string, live: boolean): Components {
  return {
    table: ({ node, children }) => (
      <RichCard title="Tabela" icon="board" copyText={source.slice(node?.position?.start.offset, node?.position?.end.offset)}>
        {/* tabela larga rola aqui dentro: com foco, as setas rolam e o leitor de tela anuncia a região */}
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Tabela">
          <table>{children}</table>
        </div>
      </RichCard>
    ),
    blockquote: ({ children }) => <Callout>{children}</Callout>,
    pre: ({ node, children }) => {
      const code = node?.children[0];
      if (code?.type !== "element" || code.tagName !== "code") return <pre>{children}</pre>;
      const language = String(code.properties.className ?? "");
      const text = textOf(code);
      const kind = language.includes("language-mermaid") ? "mermaid" : language.includes("language-svg") ? "svg" : null;
      if (!kind) {
        return (
          <CodeBlock language={codeLanguage(language)} text={text.replace(/\n$/, "")}>
            {children}
          </CodeBlock>
        );
      }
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
