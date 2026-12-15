import { useEffect, useId, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Icon } from "../ui/Icon.tsx";
import { ProviderLogo } from "../ui/ProviderLogo.tsx";
import styles from "./ModelPicker.module.css";
import { adoptSaved, choose, chosenInSession, effortName, providerName, resolveChoice, selectable, useModelChoice } from "./modelChoice.ts";
import { useEnginePreference, useSaveEnginePreference } from "./useEnginePreference.ts";
import { useEngines } from "./useEngines.ts";

type ProviderOption = { id: "claude" | "codex"; name: string; note: string | null; disabled: boolean };

/** Explicação abaixo dos provedores quando o Codex está instalado, mas o piloto não está ativo (card 250). */
export const pilotOffText = "O Codex ainda está em teste e não responde no Tino. Por enquanto, quem responde é o Claude.";

/**
 * Provedores do /api/engines. Sem resposta ainda, só o Claude, o provedor padrão. Sem a CLI, os dois mostram
 * "Não instalado" (card 248), mas só o Codex fica desligado: o Claude segue como padrão e a resposta diz se falhar.
 * O Codex instalado só fica escolhível com o piloto ativo (card 250).
 */
export function providerOptions(
  engines: readonly { id: "claude" | "codex"; name: string; status: string; pilot?: boolean }[] | undefined,
): ProviderOption[] {
  if (!engines) return [{ id: "claude", name: "Claude", note: null, disabled: false }];
  return engines.map((engine) => ({
    id: engine.id,
    name: engine.name,
    note: engine.status === "not_installed" ? "Não instalado" : selectable(engine) ? null : "Em teste",
    disabled: !selectable(engine),
  }));
}

/** Grava só com o painel fechado e só quando a escolha difere da salva: uma escolha completa, uma gravação. */
export function shouldSave(open: boolean, saveKey: string | null, savedKey: string | null): boolean {
  return !open && saveKey !== null && saveKey !== savedKey;
}

/**
 * Seletor compacto da caixa de mensagem (card 218): um botão mostra provedor, modelo e esforço atuais e abre
 * um painel com três grupos de rádio. As opções vêm do catálogo local; por enquanto a escolha não muda o agente.
 */
export function ModelPicker({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const id = useId();
  const [open, setOpen] = useState(initialOpen);
  const [announce, setAnnounce] = useState("");
  const wish = useModelChoice();
  const engines = useEngines(true);
  const saved = useEnginePreference(true);
  const save = useSaveEnginePreference();
  // Enquanto a preferência salva não chega, mostra "carregando" em vez de piscar o padrão. Se a leitura falhar, segue no padrão.
  const choice = resolveChoice(wish, saved.isPending ? undefined : engines.data?.engines);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabPressed = useRef(false);
  const providers = providerOptions(engines.data?.engines);
  const noProviders = engines.data?.engines.length === 0;
  const currentName = providerName(choice.provider);
  // Card 255 (WCAG 2.5.3): o nome acessível começa pelo texto que aparece no botão, para quem comanda por voz.
  const summary =
    choice.model && choice.effort
      ? `${currentName} ${choice.model.name} · ${effortName(choice.effort)}, provedor e modelo`
      : noProviders ? `${currentName}, sem provedores disponíveis, provedor e modelo`
      : `${currentName}, carregando os modelos, provedor e modelo`;

  const savedPreference = saved.data?.preference ?? null;
  useEffect(() => adoptSaved(savedPreference), [savedPreference]);

  // Grava a escolha efetiva (já cruzada com o catálogo) quando a pessoa escolhe algo diferente do que está salvo.
  // Card 249: com o painel aberto, cada clique só muda a escolha; a gravação sai uma vez, ao fechar.
  const toSave =
    chosenInSession() && choice.model && choice.effort
      ? { engineId: choice.provider, modelId: choice.model.id, effort: choice.effort }
      : null;
  const saveKey = toSave ? `${toSave.engineId}|${toSave.modelId}|${toSave.effort}` : null;
  const savedKey = savedPreference ? `${savedPreference.engineId}|${savedPreference.modelId}|${savedPreference.effort}` : null;
  const { mutate: persist } = save;
  useEffect(() => {
    if (!shouldSave(open, saveKey, savedKey) || !toSave) return;
    persist(toSave, { onError: () => setAnnounce("Não deu para guardar a escolha. A escolha vale até você fechar o Tino.") });
    // A chave resume a escolha; o objeto muda a cada renderização.
    // biome-ignore lint/correctness/useExhaustiveDependencies: depende só da chave da escolha e de o painel fechar
  }, [saveKey, open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>("input:checked, a")?.focus();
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
    <div
      className={styles.picker}
      ref={wrapRef}
      onBlur={(event) => {
        const byTab = tabPressed.current;
        tabPressed.current = false;
        if (event.relatedTarget) {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        } else if (open && byTab) {
          // Card 349: com Enviar desligado não há próximo controle e o foco sumiria. Ele fica no botão, e o próximo Tab
          // segue dali. Sem Tab (troca de janela, clique num texto do painel), o painel continua aberto.
          setOpen(false);
          setTimeout(() => {
            if (document.activeElement === document.body) triggerRef.current?.focus();
          });
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Tab") tabPressed.current = true;
        if (!open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        aria-label={summary}
        onClick={() => setOpen((value) => !value)}
      >
        <ProviderLogo provider={choice.provider} className={styles.logo} />
        <span className={styles.provider}>{currentName}</span>
        {choice.model && choice.effort ? (
          // Os espaços entre as partes não aparecem (o botão é flex, com gap), mas separam as palavras do texto visível
          // que o leitor de tela e o comando por voz comparam com o nome acessível (card 255).
          <>
            {" "}
            <span className={styles.model}>{choice.model.name}</span>{" "}
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>{" "}
            <span className={styles.effort}>{effortName(choice.effort)}</span>
          </>
        ) : null}
        <Icon name="chevron" className={styles.chevron} />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role="dialog"
          aria-label="Provedor, modelo e esforço"
          className={styles.panel}
        >
          {noProviders ? (
            <EmptyState compact href={routeHref({ screen: "settings" })} action="Configurar provedores">
              Nenhum provedor disponível para escolher um modelo. Confira a instalação e o login.
            </EmptyState>
          ) : (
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
                  onChange={() => update({ provider: provider.id }, `Provedor: ${provider.name}.`)}
                />
                <ProviderLogo provider={provider.id} className={styles.logo} />
                <span className={styles.optionName}>{provider.name}</span>
                {provider.note ? <span className={styles.optionNote}>{provider.note}</span> : null}
                <Mark on={choice.provider === provider.id} />
              </label>
            ))}
            {providers.some((provider) => provider.note === "Em teste") ? <p className={styles.hint}>{pilotOffText}</p> : null}
          </fieldset>
          )}
          {!noProviders && choice.models.length === 0 ? <p className={styles.note}>{engines.isError ? "Não deu para ler os modelos agora." : "Carregando os modelos…"}</p> : null}
          {choice.models.length > 0 ? (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Modelo</legend>
            {choice.models.map((model) => (
              <label key={model.id} className={styles.option}>
                <input
                  type="radio"
                  className={styles.radio}
                  name={`${id}-model`}
                  value={model.id}
                  checked={choice.model?.id === model.id}
                  onChange={() => update({ model: model.id }, `Modelo: ${model.name}.`)}
                />
                <span className={styles.optionName}>{model.name}</span>
                <Mark on={choice.model?.id === model.id} />
              </label>
            ))}
          </fieldset>
          ) : null}
          {choice.efforts.length > 0 ? (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>Esforço</legend>
            <div className={styles.segments}>
              {choice.efforts.map((effort) => (
                <label key={effort} className={styles.segment}>
                  <input
                    type="radio"
                    className={styles.radio}
                    name={`${id}-effort`}
                    value={effort}
                    checked={choice.effort === effort}
                    onChange={() => update({ effort }, `Esforço: ${effortName(effort).toLowerCase()}.`)}
                  />
                  {choice.effort === effort ? <Icon name="check" className={styles.segmentMark} /> : null}
                  <span>{effortName(effort)}</span>
                </label>
              ))}
            </div>
            {choice.efforts.length === 1 ? <p className={styles.hint}>Este modelo só tem o esforço padrão.</p> : null}
          </fieldset>
          ) : null}
          {!noProviders && <p className={styles.note}>A escolha vale para as próximas mensagens. Por enquanto, o Tino ainda responde com o Claude da configuração.</p>}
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
