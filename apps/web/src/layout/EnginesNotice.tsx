import { useEffect, useId, useRef, useState } from "react";
import { flags } from "../flags.ts";
import { Icon } from "../ui/Icon.tsx";
import { CodexConnect, codexStatus, simulatedCheckMs, startCodexCheck } from "./CodexConnect.tsx";
import styles from "./EnginesNotice.module.css";
import privacy from "./PrivacyNotice.module.css";

type Engine = { id: string; name: string; status: string; connected: boolean };
type CodexState = keyof typeof codexStatus;

/** Motores conhecidos (ADR 0027). Só o Claude está conectado; o Codex é o piloto que ainda não chegou. */
export const engines: readonly Engine[] = [
  { id: "claude", name: "Claude", status: "Conectado, pela sua assinatura", connected: true },
  { id: "codex", name: "Codex", status: "Em breve", connected: false },
];

/**
 * Lista simulada dos cards 214 e 215, usada só com a flag `enginePicker` ligada. O Codex segue o estado
 * simulado da conexão. Não reflete o estado real; o contrato com o servidor vem com o card 203.
 */
export function simulatedEngines(codex: CodexState): readonly Engine[] {
  return [
    { id: "claude", name: "Claude", status: "Conectado, pela sua assinatura", connected: true },
    { id: "codex", name: "Codex", status: codexStatus[codex], connected: codex === "conectado" },
  ];
}

/** Aceita a troca só para um motor da lista que esteja conectado; senão mantém a escolha atual. */
export function pickEngine(list: readonly Engine[], current: string, next: string): string {
  return list.some((engine) => engine.id === next && engine.connected) ? next : current;
}

/**
 * Bloco Motores da lateral. Lista cada motor com o estado e traz o seletor, marcado no motor em uso.
 * Flag desligada (padrão, card 210): seletor travado enquanto só houver um motor conectado; não grava nada.
 * Flag ligada (cards 214 e 215): lista simulada. O Codex começa desconectado e traz o passo a passo de
 * conexão; conectado, o seletor abre. A escolha vale para as próximas conversas e aparece no bloco, mas
 * fica só na memória da tela, sem servidor e sem salvar.
 */
export function EnginesNotice({
  list,
  current = "claude",
  picker = flags.enginePicker,
  codex = "desconectado",
}: {
  list?: readonly Engine[];
  current?: string;
  picker?: boolean;
  codex?: CodexState;
}) {
  const baseId = useId();
  const [codexState, setCodexState] = useState<CodexState>(codex);
  const options = list ?? (picker ? simulatedEngines(codexState) : engines);
  const [chosen, setChosen] = useState(current);
  const checked = useRef(false);

  // Conferência simulada: depois de um tempo, "conectando" vira "conectado". Nada sai da tela.
  useEffect(() => {
    if (codexState !== "conectando") return;
    const timer = setTimeout(() => setCodexState("conectado"), simulatedCheckMs);
    return () => clearTimeout(timer);
  }, [codexState]);

  // Ao conectar, o botão some: o foco vai para a opção do Codex, que acabou de abrir.
  useEffect(() => {
    if (codexState === "conectado" && checked.current) document.getElementById(`${baseId}-radio-codex`)?.focus();
  }, [codexState, baseId]);

  const canSwitch = options.filter((engine) => engine.connected).length > 1;
  const chosenName = options.find((engine) => engine.id === chosen)?.name ?? chosen;
  return (
    <details className={privacy.privacy}>
      <summary>
        <Icon name="chevron" className={privacy.chevron} />
        Motores
      </summary>
      <fieldset className={styles.engines} disabled={!canSwitch} aria-describedby={canSwitch ? undefined : `${baseId}-hint`}>
        <legend className="sr-only">Motor em uso</legend>
        {options.map((engine) => (
          // O estado fica fora do label: assim o nome lido é só o motor e o estado vem como descrição.
          <div key={engine.id} className={styles.engine}>
            <label className={styles.choice}>
              <input
                type="radio"
                name={`${baseId}-engine`}
                value={engine.id}
                id={picker ? `${baseId}-radio-${engine.id}` : undefined}
                {...(picker
                  ? {
                      checked: engine.id === chosen,
                      onChange: () => setChosen((was) => pickEngine(options, was, engine.id)),
                    }
                  : { defaultChecked: engine.id === current })}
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
      {picker ? (
        <div className={styles.picked}>
          {/* role=status: o leitor de tela anuncia a nova escolha sem tirar o foco do seletor. */}
          <p role="status" className={styles.current}>
            Próximas conversas: <strong>{chosenName}</strong>
          </p>
          <p className={styles.hint}>Lista simulada: a escolha não é salva nem enviada.</p>
        </div>
      ) : null}
      {picker && !list ? (
        <CodexConnect
          id={`${baseId}-codex`}
          state={codexState}
          onCheck={() => {
            checked.current = true;
            setCodexState(startCodexCheck);
          }}
        />
      ) : null}
    </details>
  );
}
