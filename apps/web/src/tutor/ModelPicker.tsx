import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../ui/Icon.tsx";
import { ProviderLogo } from "../ui/ProviderLogo.tsx";
import styles from "./ModelPicker.module.css";
import { choose, effortName, efforts, isEffort, isProvider, modelName, providerModels, providerName, useModelChoice } from "./modelChoice.ts";
import { useEngines } from "./useEngines.ts";

type ProviderOption = { id: string; name: string; note: string | null; disabled: boolean };

/** Provedores do /api/engines. Sem resposta ainda, só o Claude, que está sempre disponível. */
export function providerOptions(engines: readonly { id: string; name: string; status: string }[] | undefined): ProviderOption[] {
  if (!engines) return [{ id: "claude", name: "Claude", note: null, disabled: false }];
  return engines.map((engine) => ({
    id: engine.id,
    name: engine.name,
    note: engine.status === "not_installed" ? "Não instalado" : null,
    disabled: engine.status === "not_installed",
  }));
}

/**
 * Seletor compacto da caixa de mensagem (card 218): um botão mostra provedor, modelo e esforço atuais e abre
 * um painel com três grupos de rádio. Vale para as próximas mensagens; por enquanto não muda o agente.
 */
export function ModelPicker({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const id = useId();
  const [open, setOpen] = useState(initialOpen);
  const [announce, setAnnounce] = useState("");
  const choice = useModelChoice();
  const engines = useEngines(true);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const providers = providerOptions(engines.data?.engines);
  const currentName = providerName(choice.provider);
  const summary = `${currentName}, ${modelName(choice.provider, choice.model)}, esforço ${effortName(choice.effort).toLowerCase()}`;

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function update(next: Parameters<typeof choose>[0], said: string) {
    choose(next);
    setAnnounce(said);
  }

  return (
    <div className={styles.picker} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        aria-label={`Provedor e modelo: ${summary}`}
        onClick={() => setOpen((value) => !value)}
      >
        <ProviderLogo provider={choice.provider} className={styles.logo} />
        <span className={styles.provider}>{currentName}</span>
        <span className={styles.model}>{modelName(choice.provider, choice.model)}</span>
        <span className={styles.dot} aria-hidden="true">·</span>
        <span className={styles.effort}>{effortName(choice.effort)}</span>
        <Icon name="chevron" className={styles.chevron} />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role="dialog"
          aria-label="Provedor, modelo e esforço"
          className={styles.panel}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            close();
          }}
        >
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Provedor</legend>
            {providers.map((provider) => (
              <label key={provider.id} className={styles.option} data-disabled={provider.disabled || undefined}>
                <input
                  type="radio"
                  className={styles.radio}
                  name={`${id}-provider`}
                  value={provider.id}
                  checked={choice.provider === provider.id}
                  disabled={provider.disabled}
                  onChange={() => isProvider(provider.id) && update({ provider: provider.id }, `Provedor: ${provider.name}.`)}
                />
                {isProvider(provider.id) ? <ProviderLogo provider={provider.id} className={styles.logo} /> : null}
                <span className={styles.optionName}>{provider.name}</span>
                {provider.note ? <span className={styles.optionNote}>{provider.note}</span> : null}
                <Mark on={choice.provider === provider.id} />
              </label>
            ))}
          </fieldset>
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Modelo</legend>
            {providerModels[choice.provider].map((model) => (
              <label key={model.id} className={styles.option}>
                <input
                  type="radio"
                  className={styles.radio}
                  name={`${id}-model`}
                  value={model.id}
                  checked={choice.model === model.id}
                  onChange={() => update({ model: model.id }, `Modelo: ${model.name}.`)}
                />
                <span className={styles.optionName}>{model.name}</span>
                <Mark on={choice.model === model.id} />
              </label>
            ))}
          </fieldset>
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Esforço</legend>
            <div className={styles.segments}>
              {efforts.map((effort) => (
                <label key={effort.id} className={styles.segment}>
                  <input
                    type="radio"
                    className={styles.radio}
                    name={`${id}-effort`}
                    value={effort.id}
                    checked={choice.effort === effort.id}
                    onChange={() => isEffort(effort.id) && update({ effort: effort.id }, `Esforço: ${effort.name.toLowerCase()}.`)}
                  />
                  {choice.effort === effort.id ? <Icon name="check" className={styles.segmentMark} /> : null}
                  <span>{effort.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className={styles.note}>Modelos e esforço simulados: vale para as próximas mensagens, e o tino ainda responde com o Claude.</p>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {announce}
      </p>
    </div>
  );
}

/** Marca de seleção do item escolhido; o espaço fica reservado para os itens não pularem. */
function Mark({ on }: { on: boolean }) {
  return <span className={styles.mark}>{on ? <Icon name="check" /> : null}</span>;
}
