import { Fragment, type ReactNode } from "react";
import { useMessages } from "../language/language.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./ContextChips.module.css";
import { tutorMessages } from "./messages.ts";

/**
 * O que o orientador está lendo. Card 242: são só texto, então não têm cara de botão (sem contorno), ficam no tom
 * secundário e se separam por um ponto. O ponto é decorativo (aria-hidden): o leitor de tela ouve o mesmo de antes.
 */
export function ContextChips({ lessonTitle, lessonTitleLang }: { lessonTitle?: string | undefined; lessonTitleLang?: string | undefined }) {
  const t = useMessages(tutorMessages).context;
  const items: { key: string; content: ReactNode }[] = [
    { key: "perfil", content: t.profile },
    { key: "plano", content: t.plan },
    { key: "hoje", content: t.today },
  ];
  if (lessonTitle) {
    items.push({
      key: "aula",
      content: (
        <>
          <Icon name="lesson" />
          <span lang={lessonTitleLang}>{lessonTitle}</span>
        </>
      ),
    });
  }
  return (
    <div className={styles.chips}>
      <span>{t.reading}</span>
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
