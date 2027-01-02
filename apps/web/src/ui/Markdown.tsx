import type { Language } from "@tino/core";
import type { ComponentProps, ElementType, MouseEvent } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { locales, useLanguage, useMessages } from "../language/language.ts";
import { useCopy } from "../tutor/useCopy.ts";
import { Button } from "./Button.tsx";
import styles from "./Markdown.module.css";
import { MATH_ERROR_COLOR, rehypeMathFallback } from "./math-fallback.ts";
import { uiMessages } from "./messages.ts";
import "./highlight.css";

// Fórmulas só no texto da aula. `$$…$$` (no meio da frase ou em bloco) e o bloco ```math viram fórmula; `$` sozinho não,
// para "R$ 5 e R$ 10" seguir texto. Saída só MathML: o navegador desenha e o leitor de tela lê a estrutura, sem o CSS nem
// as fontes do KaTeX (que a CSP bloquearia). `trust` fica desligado: \href, \url e \html… não passam.
const lessonRemarkPlugins: ComponentProps<typeof ReactMarkdown>["remarkPlugins"] = [remarkGfm, [remarkMath, { singleDollarTextMath: false }]];

// Só as aulas colorem o código; o chat segue sem. Sem `detect` o plugin não adivinha a linguagem: bloco sem linguagem ou com linguagem desconhecida fica simples.
// svg e mermaid são desenhados pelo chat-components a partir do texto puro, então não são coloridos.
// O KaTeX roda antes, para o bloco ```math não passar pelo realce; fórmula que ele não entende volta ao texto original.
const highlightPlugins: ComponentProps<typeof ReactMarkdown>["rehypePlugins"] = [
  [rehypeKatex, { output: "mathml", trust: false, strict: "ignore", errorColor: MATH_ERROR_COLOR }],
  rehypeMathFallback,
  [rehypeHighlight, { plainText: ["svg", "mermaid"] }],
];

type TagName = "p" | "li" | "td" | "th" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

/** O texto do Markdown recebe o idioma do conteudo; os rotulos da interface (notas, botoes das figuras) ficam de fora. */
function contentTag<K extends TagName>(tag: K, lang: string, skipId?: string) {
  return function ContentTag({ node: _node, id, ...props }: ComponentProps<K> & ExtraProps) {
    const Element = tag as ElementType;
    return <Element lang={skipId !== undefined && id === skipId ? undefined : lang} id={id} {...props} />;
  };
}

function contentComponents(lang: string): Components {
  return {
    p: contentTag("p", lang),
    li: contentTag("li", lang),
    td: contentTag("td", lang),
    th: contentTag("th", lang),
    h1: contentTag("h1", lang),
    // "Notas" nasce do proprio Markdown, no idioma da interface, e nao do conteudo.
    h2: contentTag("h2", lang, "footnote-label"),
    h3: contentTag("h3", lang),
    h4: contentTag("h4", lang),
    h5: contentTag("h5", lang),
    h6: contentTag("h6", lang),
  };
}

// Um mapa por idioma, criado uma vez: a cada token do streaming o mesmo componente continua sendo o mesmo tipo,
// então o React não desmonta nem remonta os parágrafos (seleção e foco ficam onde estavam).
const contentByLanguage: Record<Language, Components> = {
  pt: contentComponents(locales.pt),
  en: contentComponents(locales.en),
};

// `highlight` marca o texto da aula: ele também fixa o tamanho do código em bloco (12,5 px), igual em toda a aula.
// O conteúdo vem de arquivos que o orientador escreve: HTML embutido é descartado, nunca renderizado.
// `contentLanguage` é o idioma do próprio texto (card 364); sem ele, os blocos herdam o da página. O idioma fica nos
// blocos de texto, e não num invólucro em volta, para não contaminar os botões e rótulos das figuras e tabelas.
export function Markdown({
  children,
  components,
  highlight = false,
  contentLanguage,
}: {
  children: string;
  components?: ComponentProps<typeof ReactMarkdown>["components"];
  highlight?: boolean;
  contentLanguage?: Language | undefined;
}) {
  const text = useMessages(uiMessages);
  const tagged = contentLanguage ? contentByLanguage[contentLanguage] : undefined;
  return (
    <div className={highlight ? `${styles.markdown} ${styles.lesson}` : styles.markdown}>
      <ReactMarkdown
        remarkPlugins={highlight ? lessonRemarkPlugins : [remarkGfm]}
        rehypePlugins={highlight ? highlightPlugins : []}
        remarkRehypeOptions={{
          footnoteLabel: text.footnotes,
          footnoteBackLabel: (referenceIndex) => text.backToReference(referenceIndex + 1),
        }}
        skipHtml
        components={{ ...tagged, a: Link, img: MarkdownImage, ...components }}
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
  const uiLanguage = useLanguage();
  if (href?.startsWith("#")) {
    const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      if (!target) return;
      target.scrollIntoView({ block: "center" });
      if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    };
    // A seta de volta da nota traz o rotulo da interface ("Voltar a referencia 1"), que nao e conteudo.
    const footnoteBack = "data-footnote-backref" in rest;
    return (
      <a {...rest} lang={footnoteBack ? locales[uiLanguage] : undefined} href={href} onClick={onClick}>
        {children}
      </a>
    );
  }
  // A janela do desktop só manda `https:` para o navegador (navigation-policy.ts): o clique em `http:` não faria nada.
  if (globalThis.location?.protocol === "app:" && href && /^http:/i.test(href)) return <BlockedLink href={href}>{children}</BlockedLink>;
  return (
    <a {...rest} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function BlockedLink({ href, children }: ComponentProps<"a">) {
  const text = useMessages(uiMessages);
  const lang = locales[useLanguage()];
  const { copied, failed, copy } = useCopy(href!);
  // No link escrito como o próprio endereço, ele já está à vista.
  const bare = children === href;
  return (
    <span>
      {children} <span lang={lang}>({bare ? null : `${href}, `}{text.blockedLink})</span>{" "}
      <Button variant="outline" className={styles.copyAddress} lang={lang} onClick={copy}>{copied ? text.addressCopied : text.copyAddress}</Button>
      {failed ? <span lang={lang} role="alert"> {text.addressCopyFailed}</span> : null}
    </span>
  );
}

// A CSP bloqueia imagem de fora, que viraria um ícone quebrado; no lugar dela fica o texto alternativo.
function MarkdownImage({ alt }: ComponentProps<"img">) {
  const text = useMessages(uiMessages);
  return <span className={styles.imageFallback}>{text.image(alt)}</span>;
}
