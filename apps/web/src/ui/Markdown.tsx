import type { ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";
import "./highlight.css";

// Só as aulas colorem o código; o chat segue sem. Sem `detect` o plugin não adivinha a linguagem: bloco sem linguagem ou com linguagem desconhecida fica simples.
// svg e mermaid são desenhados pelo chat-components a partir do texto puro, então não são coloridos.
const highlightPlugins: ComponentProps<typeof ReactMarkdown>["rehypePlugins"] = [[rehypeHighlight, { plainText: ["svg", "mermaid"] }]];

// `highlight` marca o texto da aula: ele também fixa o tamanho do código em bloco (12,5 px), igual em toda a aula.
// O conteúdo vem de arquivos que o orientador escreve: HTML embutido é descartado, nunca renderizado.
export function Markdown({
  children,
  components,
  highlight = false,
}: {
  children: string;
  components?: ComponentProps<typeof ReactMarkdown>["components"];
  highlight?: boolean;
}) {
  return (
    <div className={highlight ? `${styles.markdown} ${styles.lesson}` : styles.markdown}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={highlight ? highlightPlugins : []} skipHtml components={{ a: ExternalLink, ...components }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}

function ExternalLink({ href, children }: ComponentProps<"a">) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
