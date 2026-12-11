import styles from "./ServerNotice.module.css";

/** Aparece quando o servidor não responde há um tempo; no desktop, aponta o "Tentar religar" da bandeja. */
export function ServerNotice({ port, desktop }: { port: number | null; desktop: boolean }) {
  const where = port === null ? "o servidor" : `o servidor na porta ${port}`;
  return (
    <div className={styles.notice} role="alert">
      <p className={styles.title}>Sem resposta do servidor</p>
      <p className={styles.body}>
        O Tino não consegue falar com {where}. Outro programa pode estar usando essa porta.{" "}
        {desktop
          ? "No ícone do Tino na bandeja, perto do relógio, escolha Tentar religar o servidor."
          : "Confira se o servidor está rodando."}
      </p>
    </div>
  );
}
