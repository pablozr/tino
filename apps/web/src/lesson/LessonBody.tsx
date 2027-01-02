import { useMemo } from "react";
import type { Components } from "react-markdown";
import { chatComponents } from "../tutor/rich/chat-components.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import type { lessonOutline } from "./outline.ts";
import styles from "./LessonBody.module.css";

// Os blocos ricos são os do chat (mermaid, svg, tabela, destaque); só o visual muda, em LessonBody.module.css.
// Sem `outline`, o texto é o de um passo, que já tem h2 próprio: ### continua h3 e não entra no índice.
export function LessonBody({ explanation, outline }: { explanation: string; outline?: ReturnType<typeof lessonOutline> }) {
  // `outline` é um array novo a cada render; as âncoras só mudam com a explicação, e componentes estáveis evitam redesenhar o diagrama.
  const key = outline?.map((entry) => `${entry.line ?? ""}:${entry.anchor}`).join("|");
  const components = useMemo(() => {
    if (!outline) return chatComponents(explanation, false);
    const anchors = new Map(outline.flatMap((entry) => (entry.line ? [[entry.line, entry.anchor] as const] : [])));
    return {
      ...chatComponents(explanation, false),
      // A aula tem h1 no título e o "## Explicação" não aparece; ### é a seção e vira h2, #### vira h3, sem pular nível.
      h3: ({ node, children }) => <h2 id={anchors.get(node?.position?.start.line ?? 0)}>{children}</h2>,
      h4: ({ children }) => <h3>{children}</h3>,
    } satisfies Components;
  }, [explanation, key]);
  return (
    <div className={styles.body}>
      <Markdown highlight components={components}>{explanation}</Markdown>
    </div>
  );
}
