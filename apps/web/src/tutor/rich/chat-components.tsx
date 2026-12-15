import type { ReactNode } from "react";
import type { Components } from "react-markdown";
import { useMessages } from "../../language/language.ts";
import { tutorMessages } from "../messages.ts";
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

function TableCard({ source, children }: { source: string; children: ReactNode }) {
  const t = useMessages(tutorMessages).rich;
  return (
    <RichCard title={t.table} icon="board" copyText={source}>
      {/* tabela larga rola aqui dentro: com foco, as setas rolam e o leitor de tela anuncia a região */}
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={t.table}>
        <table>{children}</table>
      </div>
    </RichCard>
  );
}

/** Enquanto a resposta chega, o desenho ainda está incompleto. */
function PendingDrawing({ kind, source }: { kind: "mermaid" | "svg"; source: string }) {
  const t = useMessages(tutorMessages).rich;
  return (
    <RichCard title={kind === "mermaid" ? t.diagram : t.illustration} icon="board" copyText={source}>
      <p className={styles.waiting}>{t.drawing}</p>
    </RichCard>
  );
}

export function chatComponents(source: string, live: boolean): Components {
  return {
    table: ({ node, children }) => (
      <TableCard source={source.slice(node?.position?.start.offset, node?.position?.end.offset)}>{children}</TableCard>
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
      if (live) return <PendingDrawing kind={kind} source={text} />;
      return kind === "mermaid" ? <MermaidBlock source={text} /> : <SvgBlock source={text} />;
    },
  };
}
