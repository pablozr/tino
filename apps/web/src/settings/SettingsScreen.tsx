import { TopBar } from "../layout/TopBar.tsx";
import { ProvidersSection } from "./ProvidersSection.tsx";
import styles from "./SettingsScreen.module.css";

/** Tela Configurações, aberta pela lateral. Por enquanto só com a seção Provedores. */
export function SettingsScreen() {
  return (
    <>
      <TopBar title="Configurações" />
      <div className={styles.body}>
        <ProvidersSection />
      </div>
    </>
  );
}
