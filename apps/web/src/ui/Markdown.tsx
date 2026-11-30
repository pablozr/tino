import type { ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";

// O conteúdo vem de arquivos que o orientador escreve: HTML embutido é descartado, nunca renderizado.
export function Markdown({ children, components }: { children: string; components?: ComponentProps<typeof ReactMarkdown>["components"] }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{ a: ExternalLink, ...components }}>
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
