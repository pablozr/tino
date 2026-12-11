import type { ReactNode, Ref } from "react";
import { Icon } from "../ui/Icon.tsx";
import { ProviderLogo } from "../ui/ProviderLogo.tsx";
import styles from "./SettingsScreen.module.css";

const badgeIcon = { ok: "check", wait: "clock", off: "circleDashed", unknown: "info" } as const;

/**
 * Cartão de um provedor: nome, selo de estado (ícone e texto, para não depender só da cor) e o conteúdo
 * do login. O selo é a descrição do cartão, então o leitor de tela ouve o estado junto com o nome.
 * Com `logo` (card 231, flag `enginePicker`), a marca oficial vem antes do nome; ela é decorativa e não muda o
 * nome acessível do cartão.
 */
export function ProviderCard({
  id,
  name,
  status,
  tone,
  logo,
  headingRef,
  children,
}: {
  id: string;
  name: string;
  status: string;
  tone: keyof typeof badgeIcon;
  logo?: "claude" | "codex";
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <li className={styles.card} aria-labelledby={`${id}-name`} aria-describedby={`${id}-status`}>
      <div className={styles.cardHead}>
        <h3 id={`${id}-name`} ref={headingRef} tabIndex={-1} className={styles.cardName}>
          {logo ? <ProviderLogo provider={logo} className={styles.cardLogo} /> : null}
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
