import { useMemo } from "react";
import type { Components } from "react-markdown";
import { chatComponents } from "../tutor/rich/chat-components.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import type { lessonOutline } from "./outline.ts";
import styles from "./LessonBody.module.css";

// Os blocos ricos são os do chat (mermaid, svg, tabela, destaque); só o visual muda, em LessonBody.module.css.
export function lessonComponents(source: string, outline: ReturnType<typeof lessonOutline>): Components {
  const anchors = new Map(outline.flatMap((entry) => (entry.line ? [[entry.line, entry.anchor] as const] : [])));
  return {
    ...chatComponents(source, false),
    h3: ({ node, children }) => <h3 id={anchors.get(node?.position?.start.line ?? 0)}>{children}</h3>,
  };
}

export function LessonBody({ explanation, outline }: { explanation: string; outline: ReturnType<typeof lessonOutline> }) {
  // `outline` é um array novo a cada render; as âncoras só mudam com a explicação, e os componentes estáveis evitam redesenhar o diagrama.
  const key = outline.map((entry) => `${entry.line ?? ""}:${entry.anchor}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const components = useMemo(() => lessonComponents(explanation, outline), [explanation, key]);
  return (
    <div className={styles.body}>
      <Markdown components={components}>{explanation}</Markdown>
    </div>
  );
}
