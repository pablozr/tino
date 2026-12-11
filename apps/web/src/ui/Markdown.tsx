import type { ComponentProps, MouseEvent } from "react";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";
import "./highlight.css";

// Só as aulas colorem o código; o chat segue sem. Sem `detect` o plugin não adivinha a linguagem: bloco sem linguagem ou com linguagem desconhecida fica simples.
// svg e mermaid são desenhados pelo chat-components a partir do texto puro, então não são coloridos.
const highlightPlugins: ComponentProps<typeof ReactMarkdown>["rehypePlugins"] = [[rehypeHighlight, { plainText: ["svg", "mermaid"] }]];

// Notas de rodapé do GFM: o título escondido e o link de volta são lidos pelo leitor de tela, então em português.
const remarkRehypeOptions: ComponentProps<typeof ReactMarkdown>["remarkRehypeOptions"] = {
  footnoteLabel: "Notas",
  footnoteBackLabel: (referenceIndex) => `Voltar à referência ${referenceIndex + 1}`,
};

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
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={highlight ? highlightPlugins : []}
        remarkRehypeOptions={remarkRehypeOptions}
        skipHtml
        components={{ a: Link, img: MarkdownImage, ...components }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

// Link para dentro do texto (nota de rodapé) não pode mexer no hash: ele é a rota do app. Rola até o alvo e leva o foco
// junto (a nota ganha tabindex -1), para o leitor de tela ler a nota e o próximo Tab seguir dali.
// Os demais atributos (id, aria-label, data-footnote-*) seguem no link: a nota volta à referência pelo id.
function Link({ node, href, children, ...rest }: ComponentProps<"a"> & ExtraProps) {
  if (href?.startsWith("#")) {
    const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      if (!target) return;
      target.scrollIntoView({ block: "center" });
      if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    };
    return (
      <a {...rest} href={href} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <a {...rest} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

// A CSP bloqueia imagem de fora, que viraria um ícone quebrado; no lugar dela fica o texto alternativo.
function MarkdownImage({ alt }: ComponentProps<"img">) {
  return <span className={styles.imageFallback}>{alt ? `Imagem: ${alt}` : "Imagem"}</span>;
}
