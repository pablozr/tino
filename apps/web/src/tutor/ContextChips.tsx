import { Icon } from "../ui/Icon.tsx";
import styles from "./ContextChips.module.css";

export function ContextChips({ lessonTitle }: { lessonTitle?: string | undefined }) {
  return (
    <div className={styles.chips}>
      <span>Lendo</span>
      <span className={styles.chip}>perfil</span>
      <span className={styles.chip}>plano</span>
      <span className={styles.chip}>hoje</span>
      {lessonTitle ? (
        <span className={styles.chip}>
          <Icon name="lesson" />
          {lessonTitle}
        </span>
      ) : null}
    </div>
  );
}
