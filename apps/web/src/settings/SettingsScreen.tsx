import type { SelectorEngineId } from "@tino/core";
import { useMessages } from "../language/language.ts";
import { TopBar } from "../layout/TopBar.tsx";
import { AboutSection } from "./AboutSection.tsx";
import { AppearanceSection } from "./AppearanceSection.tsx";
import { BackupsSection } from "./BackupsSection.tsx";
import { LanguageSection } from "./LanguageSection.tsx";
import { settingsMessages } from "./messages.ts";
import { ProvidersSection } from "./ProvidersSection.tsx";
import { ReminderSection } from "./ReminderSection.tsx";
import styles from "./SettingsScreen.module.css";

/**
 * Tela Configurações, aberta pela lateral.
 * Com `provider` (vindo do aviso da conversa, card 235), o foco chega no cartão daquele provedor.
 */
export function SettingsScreen({ provider }: { provider?: SelectorEngineId } = {}) {
  const text = useMessages(settingsMessages);
  return (
    <>
      <TopBar large title={text.title} />
      <div className={styles.body}>
        <AppearanceSection />
        <LanguageSection />
        <ReminderSection />
        <ProvidersSection focus={provider} />
        <BackupsSection />
        <AboutSection />
      </div>
    </>
  );
}
