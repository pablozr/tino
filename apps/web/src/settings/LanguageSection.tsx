import type { Language } from "@tino/core";
import { useId } from "react";
import { locales, useLanguage, useMessages } from "../language/language.ts";
import { useSaveLanguage } from "../language/useSaveLanguage.ts";
import { settingsMessages } from "./messages.ts";
import styles from "./SettingsScreen.module.css";

// Cada idioma aparece no próprio idioma, para ser achado por quem não lê o atual.
const options: { language: Language; name: string }[] = [
  { language: "pt", name: "Português" },
  { language: "en", name: "English" },
];

/** Seção Idioma das Configurações: a troca vale na hora para todas as telas. */
export function LanguageSection() {
  const text = useMessages(settingsMessages).language;
  const current = useLanguage();
  const save = useSaveLanguage();
  const id = useId();
  const picked = save.isPending ? save.variables : current;

  return (
    <section className={styles.section} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.sectionTitle}>
        {text.title}
      </h2>
      <div role="radiogroup" aria-labelledby={`${id}-title`} className={styles.languages}>
        {options.map(({ language, name }) => (
          <label key={language} lang={locales[language]} className={styles.language}>
            <input
              type="radio"
              name={`${id}-language`}
              value={language}
              checked={picked === language}
              onChange={() => save.mutate(language)}
            />
            {name}
          </label>
        ))}
      </div>
      {save.isError ? (
        <p role="alert" className={styles.note}>
          {text.saveError}
        </p>
      ) : null}
    </section>
  );
}
