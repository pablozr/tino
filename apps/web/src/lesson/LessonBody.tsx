import { Markdown } from "../ui/Markdown.tsx";
import type { lessonOutline } from "./outline.ts";
import styles from "./LessonBody.module.css";

export function LessonBody({ explanation, outline }: { explanation: string; outline: ReturnType<typeof lessonOutline> }) {
  const anchors = new Map(outline.flatMap((entry) => (entry.line ? [[entry.line, entry.anchor] as const] : [])));
  return (
    <div className={styles.body}>
      <Markdown components={{ h3: ({ node, children }) => <h3 id={anchors.get(node?.position?.start.line ?? 0)}>{children}</h3> }}>
        {explanation}
      </Markdown>
    </div>
  );
}
