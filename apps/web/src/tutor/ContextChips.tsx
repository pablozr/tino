import { Fragment, type ReactNode } from "react";
import { Icon } from "../ui/Icon.tsx";
import styles from "./ContextChips.module.css";

/**
 * O que o orientador está lendo. Card 242: são só texto, então não têm cara de botão (sem contorno), ficam no tom
 * secundário e se separam por um ponto. O ponto é decorativo (aria-hidden): o leitor de tela ouve o mesmo de antes.
 */
export function ContextChips({ lessonTitle }: { lessonTitle?: string | undefined }) {
  const items: { key: string; content: ReactNode }[] = [
    { key: "perfil", content: "perfil" },
    { key: "plano", content: "plano" },
    { key: "hoje", content: "hoje" },
  ];
  if (lessonTitle) {
    items.push({
      key: "aula",
      content: (
        <>
          <Icon name="lesson" />
          {lessonTitle}
        </>
      ),
    });
  }
  return (
    <div className={styles.chips}>
      <span>Lendo</span>
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {index > 0 ? (
            <span aria-hidden="true">
              ·
            </span>
          ) : null}
          <span className={styles.chip}>{item.content}</span>
        </Fragment>
      ))}
    </div>
  );
}
