import { useId } from "react";
import { setTheme, useThemePreference } from "../appearance/theme.ts";
import { useMessages } from "../language/language.ts";
import styles from "./AppearanceSection.module.css";
import { settingsMessages } from "./messages.ts";
import shared from "./SettingsScreen.module.css";

const options = ["dark", "light", "auto"] as const;

/** Seção Aparência: cada opção mostra uma miniatura da janela no próprio tema. */
export function AppearanceSection() {
  const text = useMessages(settingsMessages).appearance;
  const picked = useThemePreference();
  const id = useId();
  return (
    <section className={shared.section} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={shared.sectionTitle}>{text.title}</h2>
      <div role="radiogroup" aria-labelledby={`${id}-title`} className={styles.options}>
        {options.map((option) => (
          <label key={option} className={styles.option}>
            <input type="radio" name={`${id}-theme`} value={option} checked={picked === option} onChange={() => setTheme(option)} />
            <span className={styles.window} data-look={option} aria-hidden="true">
              <span className={styles.page} />
            </span>
            {text[option]}
          </label>
        ))}
      </div>
    </section>
  );
}
