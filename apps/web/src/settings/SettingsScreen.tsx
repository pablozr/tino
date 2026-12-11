import type { SelectorEngineId } from "@tino/core";
import { TopBar } from "../layout/TopBar.tsx";
import { ProvidersSection } from "./ProvidersSection.tsx";
import styles from "./SettingsScreen.module.css";

/**
 * Tela Configurações, aberta pela lateral. Por enquanto só com a seção Provedores.
 * Com `provider` (vindo do aviso da conversa, card 235), o foco chega no cartão daquele provedor.
 */
export function SettingsScreen({ provider }: { provider?: SelectorEngineId } = {}) {
  return (
    <>
      <TopBar title="Configurações" />
      <div className={styles.body}>
        <ProvidersSection focus={provider} />
      </div>
    </>
  );
}
