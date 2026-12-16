import { useMemo } from "react";
import type { Components } from "react-markdown";
import { useContentTags } from "../language/ContentLanguage.tsx";
import { chatComponents } from "../tutor/rich/chat-components.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import type { lessonOutline } from "./outline.ts";
import styles from "./LessonBody.module.css";

// Os blocos ricos são os do chat (mermaid, svg, tabela, destaque); só o visual muda, em LessonBody.module.css.
export function LessonBody({ explanation, outline }: { explanation: string; outline: ReturnType<typeof lessonOutline> }) {
  // `outline` é um array novo a cada render; as âncoras só mudam com a explicação, e componentes estáveis evitam redesenhar o diagrama.
  const key = outline.map((entry) => `${entry.line ?? ""}:${entry.anchor}`).join("|");
  const { language, lang } = useContentTags();
  const bodyLang = lang(explanation);
  const components = useMemo(() => {
    const anchors = new Map(outline.flatMap((entry) => (entry.line ? [[entry.line, entry.anchor] as const] : [])));
    return {
      ...chatComponents(explanation, false),
      // A aula tem h1 no título e o "## Explicação" não aparece; ### é a seção e vira h2, #### vira h3, sem pular nível.
      h3: ({ node, children }) => <h2 id={anchors.get(node?.position?.start.line ?? 0)} lang={bodyLang}>{children}</h2>,
      h4: ({ children }) => <h3 lang={bodyLang}>{children}</h3>,
    } satisfies Components;
  }, [explanation, key, bodyLang]);
  return (
    <div className={styles.body}>
      <Markdown highlight components={components} contentLanguage={language(explanation)}>{explanation}</Markdown>
    </div>
  );
}
