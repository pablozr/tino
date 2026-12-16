import { useMessages } from "../language/language.ts";
import { focusScreenHeading } from "../layout/heading.ts";
import { Button } from "./Button.tsx";
import styles from "./ErrorState.module.css";
import { uiMessages } from "./messages.ts";

// Falha ao carregar uma tela: a frase, uma nova tentativa e, com todayHref, o caminho de volta ao Hoje
export function ErrorState({
  message,
  onRetry,
  todayHref,
  className,
}: {
  message: string;
  onRetry?: () => void;
  todayHref?: string;
  className?: string;
}) {
  const text = useMessages(uiMessages);
  return (
    <div role="alert" className={[styles.state, className].filter(Boolean).join(" ")}>
      <p className={styles.text}>{message}</p>
      <div className={styles.actions}>
        {onRetry ? (
          <Button
            variant="outline"
            onClick={() => {
              onRetry();
              focusScreenHeading();
            }}
          >
            {text.retry}
          </Button>
        ) : null}
        {todayHref ? (
          <a href={todayHref} className={styles.back}>
            {text.backToToday}
          </a>
        ) : null}
      </div>
    </div>
  );
}
