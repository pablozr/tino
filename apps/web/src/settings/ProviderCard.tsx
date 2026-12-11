import type { ReactNode, Ref } from "react";
import { Icon } from "../ui/Icon.tsx";
import styles from "./SettingsScreen.module.css";

const badgeIcon = { ok: "check", wait: "clock", off: "circleDashed" } as const;

/**
 * Cartão de um provedor: nome, selo de estado (ícone e texto, para não depender só da cor) e o conteúdo
 * do login. O selo é a descrição do cartão, então o leitor de tela ouve o estado junto com o nome.
 */
export function ProviderCard({
  id,
  name,
  status,
  tone,
  headingRef,
  children,
}: {
  id: string;
  name: string;
  status: string;
  tone: keyof typeof badgeIcon;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <li className={styles.card} aria-labelledby={`${id}-name`} aria-describedby={`${id}-status`}>
      <div className={styles.cardHead}>
        <h3 id={`${id}-name`} ref={headingRef} tabIndex={-1} className={styles.cardName}>
          {name}
        </h3>
        <span id={`${id}-status`} className={styles.badge} data-tone={tone}>
          <Icon name={badgeIcon[tone]} />
          {status}
        </span>
      </div>
      {children}
    </li>
  );
}
