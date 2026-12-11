import { useId } from "react";
import { Icon } from "../ui/Icon.tsx";
import styles from "./EnginesNotice.module.css";
import privacy from "./PrivacyNotice.module.css";

type Engine = { id: string; name: string; status: string; connected: boolean };

/** Motores conhecidos (ADR 0027). Só o Claude está conectado; o Codex é o piloto que ainda não chegou. */
export const engines: readonly Engine[] = [
  { id: "claude", name: "Claude", status: "Conectado, pela sua assinatura", connected: true },
  { id: "codex", name: "Codex", status: "Em breve", connected: false },
];

/**
 * Base do seletor de motor (card 210): lista cada motor com o estado e já traz o seletor, marcado no motor em uso.
 * Fica desabilitado enquanto só houver um motor conectado e não grava nada: sem onChange, sem servidor.
 */
export function EnginesNotice({ list = engines, current = "claude" }: { list?: readonly Engine[]; current?: string }) {
  const baseId = useId();
  const canSwitch = list.filter((engine) => engine.connected).length > 1;
  return (
    <details className={privacy.privacy}>
      <summary>
        <Icon name="chevron" className={privacy.chevron} />
        Motores
      </summary>
      <fieldset className={styles.engines} disabled={!canSwitch} aria-describedby={canSwitch ? undefined : `${baseId}-hint`}>
        <legend className="sr-only">Motor em uso</legend>
        {list.map((engine) => (
          // O estado fica fora do label: assim o nome lido é só o motor e o estado vem como descrição.
          <div key={engine.id} className={styles.engine}>
            <label className={styles.choice}>
              <input
                type="radio"
                name={`${baseId}-engine`}
                value={engine.id}
                defaultChecked={engine.id === current}
                disabled={!engine.connected || undefined}
                aria-describedby={`${baseId}-${engine.id}`}
              />
              <span className={styles.name}>{engine.name}</span>
            </label>
            <span id={`${baseId}-${engine.id}`} className={styles.status}>
              {engine.status}
            </span>
          </div>
        ))}
        {canSwitch ? null : (
          <p id={`${baseId}-hint`} className={styles.hint}>
            A troca abre quando houver outro motor conectado.
          </p>
        )}
      </fieldset>
    </details>
  );
}
