import { Icon } from "../ui/Icon.tsx";
import styles from "./PrivacyNotice.module.css";

export const privacyMapUrl = "https://github.com/pablozr/tino/blob/main/docs/mapa-privacidade.md";

/** O que fica no computador e o que sai, em poucas linhas, a partir de docs/mapa-privacidade.md. Fechado por padrão. */
export function PrivacyNotice() {
  return (
    <details className={styles.privacy}>
      <summary>
        <Icon name="chevron" className={styles.chevron} />
        Privacidade
      </summary>
      <ul className={styles.list}>
        <li>Seus estudos ficam neste computador, na pasta do cofre.</li>
        <li>
          O orientador, a correção e a criação de aulas enviam ao Claude o que a tarefa precisa: sua mensagem, trechos do
          estudo e do progresso e suas respostas.
        </li>
        <li>A pesquisa e o título dos links guardados acessam a web.</li>
      </ul>
      <a className={styles.link} href={privacyMapUrl} target="_blank" rel="noopener noreferrer">
        Ver o mapa completo
      </a>
    </details>
  );
}
