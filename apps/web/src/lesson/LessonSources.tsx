import type { PublicLesson } from "@tino/core";
import { useMessages } from "../language/language.ts";
import styles from "./LessonSources.module.css";
import { lessonMessages } from "./messages.ts";

/** Só https vira link, como no app desktop, que não abre outro esquema; o resto aparece como texto. */
function webAddress(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed : null;
  } catch {
    return null;
  }
}

/** As páginas que a aula registra ter lido. Sem nenhuma, diz isso; não afirma nada além do que o arquivo guarda. */
export function LessonSources({ sources }: { sources: PublicLesson["sources"] }) {
  const t = useMessages(lessonMessages);
  if (!sources?.length) return <p className={styles.none}>{t.sources.none}</p>;
  return (
    <section aria-labelledby="fontes-titulo" className={styles.sources}>
      <h2 id="fontes-titulo" className={styles.title}>{t.sources.title}</h2>
      <ul className={styles.list}>
        {sources.map((source, index) => {
          const address = webAddress(source.url);
          return (
            <li key={index}>
              {address ? (
                <>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
                  <span className={styles.domain}>{address.hostname}</span>
                </>
              ) : (
                source.title
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
