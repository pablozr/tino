import { Button } from "./Button.tsx";
import styles from "./ErrorState.module.css";

// Falha ao carregar uma tela: a frase, uma nova tentativa e, com todayHref, o caminho de volta ao Hoje
export function ErrorState({
  message,
  onRetry,
  todayHref,
  className,
}: {
  message: string;
  onRetry: () => void;
  todayHref?: string;
  className?: string;
}) {
  return (
    <div role="alert" className={[styles.state, className].filter(Boolean).join(" ")}>
      <p className={styles.text}>{message}</p>
      <div className={styles.actions}>
        <Button variant="outline" onClick={onRetry}>
          Tentar de novo
        </Button>
        {todayHref ? (
          <a href={todayHref} className={styles.back}>
            Voltar ao Hoje
          </a>
        ) : null}
      </div>
    </div>
  );
}
