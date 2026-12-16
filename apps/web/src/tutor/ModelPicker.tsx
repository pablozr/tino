import type { Language } from "@tino/core";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { useLanguage } from "../language/language.ts";
import { EmptyState } from "../ui/EmptyState.tsx";
import { Icon } from "../ui/Icon.tsx";
import { ProviderLogo } from "../ui/ProviderLogo.tsx";
import { tutorMessages } from "./messages.ts";
import styles from "./ModelPicker.module.css";
import { adoptSaved, choose, chosenInSession, modelName, providerName, resolveChoice, selectable, useModelChoice } from "./modelChoice.ts";
import { useEnginePreference, useSaveEnginePreference } from "./useEnginePreference.ts";
import { useEngines } from "./useEngines.ts";

type ProviderOption = { id: "claude" | "codex"; name: string; note: string | null; disabled: boolean };

/**
 * Provedores do /api/engines. Sem resposta ainda, só o Claude, o provedor padrão. Sem a CLI, os dois mostram
 * "Não instalado" (card 248), mas só o Codex fica desligado: o Claude segue como padrão e a resposta diz se falhar.
 * O Codex instalado só fica escolhível com o piloto ativo (card 250).
 */
export function providerOptions(
  engines: readonly { id: "claude" | "codex"; name: string; status: string; pilot?: boolean }[] | undefined,
  language: Language,
): ProviderOption[] {
  const t = tutorMessages[language].picker;
  if (!engines) return [{ id: "claude", name: "Claude", note: null, disabled: false }];
  return engines.map((engine) => ({
    id: engine.id,
    name: engine.name,
    note: engine.status === "not_installed" ? t.notInstalled : selectable(engine) ? null : t.inTesting,
    disabled: !selectable(engine),
  }));
}

/** Grava só com o painel fechado e só quando a escolha difere da salva: uma escolha completa, uma gravação. */
export function shouldSave(open: boolean, saveKey: string | null, savedKey: string | null): boolean {
  return !open && saveKey !== null && saveKey !== savedKey;
}

/** Vão entre o botão e o painel (o `bottom` do CSS) mais a folga até a borda da área visível. */
const PANEL_MARGIN = 16;

/** Áreas em volta do botão que cortam o painel (ex.: o cartão, abaixo da barra de título). */
function clippingBoxes(element: HTMLElement) {
  const boxes: HTMLElement[] = [];
  for (let box = element.parentElement; box; box = box.parentElement) {
    if (/auto|scroll|hidden|clip/.test(getComputedStyle(box).overflowY)) boxes.push(box);
  }
  return boxes;
}

/** A opção com foco, quando está inteira à vista na rolagem do painel. Quem rolou para longe dela não deve ser puxado de volta. */
function visibleFocus(panel: HTMLElement) {
  const focused = document.activeElement;
  if (!focused || focused === panel || !panel.contains(focused)) return null;
  const option = focused.closest("label") ?? focused;
  const box = option.getBoundingClientRect();
  const area = panel.getBoundingClientRect();
  return box.top >= area.top - 1 && box.bottom <= area.bottom + 1 ? option : null;
}

/** Espaço livre acima do botão, até a borda mais baixa das áreas que cortam o painel. */
function roomAbove(element: HTMLElement) {
  const top = Math.max(0, ...clippingBoxes(element).map((box) => box.getBoundingClientRect().top));
  return element.getBoundingClientRect().top - top - PANEL_MARGIN;
}

/**
 * Seletor compacto da caixa de mensagem (card 218): um botão mostra provedor, modelo e esforço atuais e abre
 * um painel com três grupos de rádio. As opções vêm do catálogo local; por enquanto a escolha não muda o agente.
 */
export function ModelPicker({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const id = useId();
  const language = useLanguage();
  const t = tutorMessages[language].picker;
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
  const providers = providerOptions(engines.data?.engines, language);
  const noProviders = engines.data?.engines.length === 0;
  const currentName = providerName(choice.provider);
  // Card 255 (WCAG 2.5.3): o nome acessível começa pelo texto que aparece no botão, para quem comanda por voz.
  const summary =
    choice.model && choice.effort
      ? t.summary(`${currentName} ${modelName(choice.model.id, language)} · ${t.efforts[choice.effort]}`)
      : noProviders ? t.summaryNone(currentName)
      : t.summaryLoading(currentName);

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
    persist(toSave, { onError: () => setAnnounce(t.saveError) });
    // A chave resume a escolha; o objeto muda a cada renderização.
    // biome-ignore lint/correctness/useExhaustiveDependencies: depende só da chave da escolha e de o painel fechar
  }, [saveKey, open]);

  // Card 354: com zoom de 200% o painel é mais alto que o espaço acima do botão. Ele fica do tamanho que cabe e rola por dentro.
  // Roda antes do efeito que põe o foco no painel, para o navegador já rolar até o item certo.
  useLayoutEffect(() => {
    if (!open) return;
    function fit() {
      const wrap = wrapRef.current;
      const panel = panelRef.current;
      if (!wrap || !panel) return;
      // No Estudo com zoom a página rola: traz o botão para o fim da área visível e ganha o espaço todo acima dele.
      if (roomAbove(wrap) < panel.scrollHeight) wrap.scrollIntoView({ block: "end" });
      const before = panel.clientHeight;
      const option = visibleFocus(panel);
      panel.style.maxHeight = `${Math.max(0, roomAbove(wrap))}px`;
      // O painel mudou de altura já aberto: a opção com foco que estava à vista continua à vista.
      if (panel.clientHeight !== before) option?.scrollIntoView({ block: "nearest" });
    }
    // Card 359: um aviso novo no topo encolhe essas áreas sem mudar o tamanho da janela.
    const areas = new ResizeObserver(fit);
    function watch() {
      areas.disconnect();
      if (wrapRef.current) for (const box of clippingBoxes(wrapRef.current)) areas.observe(box);
    }
    // Com a janela ou o zoom novos, outras áreas podem passar a cortar o painel.
    function onResize() {
      fit();
      watch();
    }
    fit();
    watch();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      areas.disconnect();
    };
  }, [open]);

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
          // segue dali. Sem Tab (troca de janela), o painel continua aberto.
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
            <span className={styles.model}>{modelName(choice.model.id, language)}</span>{" "}
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>{" "}
            <span className={styles.effort}>{t.efforts[choice.effort]}</span>
          </>
        ) : null}
        <Icon name="chevron" className={styles.chevron} />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          role="dialog"
          aria-label={t.panel}
          // Card 354: clicar num texto ou na barra de rolagem deixa o foco no painel, não no <main>, que o fecharia.
          tabIndex={-1}
          className={styles.panel}
        >
          {noProviders ? (
            <EmptyState compact href={routeHref({ screen: "settings" })} action={t.configure}>
              {t.none}
            </EmptyState>
          ) : (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{t.provider}</legend>
            {providers.map((provider) => (
              <label key={provider.id} className={styles.option} data-disabled={provider.disabled || undefined}>
                <input
                  type="radio"
                  className={styles.radio}
                  name={`${id}-provider`}
                  value={provider.id}
                  checked={choice.provider === provider.id}
                  disabled={provider.disabled}
                  onChange={() => update({ provider: provider.id }, t.chose(t.provider, provider.name))}
                />
                <ProviderLogo provider={provider.id} className={styles.logo} />
                <span className={styles.optionName}>{provider.name}</span>
                {provider.note ? <span className={styles.optionNote}>{provider.note}</span> : null}
                <Mark on={choice.provider === provider.id} />
              </label>
            ))}
            {providers.some((provider) => provider.note === t.inTesting) ? <p className={styles.hint}>{t.pilotOff}</p> : null}
          </fieldset>
          )}
          {!noProviders && choice.models.length === 0 ? <p className={styles.note}>{engines.isError ? t.loadError : t.loading}</p> : null}
          {choice.models.length > 0 ? (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{t.model}</legend>
            {choice.models.map((model) => (
              <label key={model.id} className={styles.option}>
                <input
                  type="radio"
                  className={styles.radio}
                  name={`${id}-model`}
                  value={model.id}
                  checked={choice.model?.id === model.id}
                  onChange={() => update({ model: model.id }, t.chose(t.model, modelName(model.id, language)))}
                />
                <span className={styles.optionName}>{modelName(model.id, language)}</span>
                <Mark on={choice.model?.id === model.id} />
              </label>
            ))}
          </fieldset>
          ) : null}
          {choice.efforts.length > 0 ? (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{t.effort}</legend>
            <div className={styles.segments}>
              {choice.efforts.map((effort) => (
                <label key={effort} className={styles.segment}>
                  <input
                    type="radio"
                    className={styles.radio}
                    name={`${id}-effort`}
                    value={effort}
                    checked={choice.effort === effort}
                    onChange={() => update({ effort }, t.chose(t.effort, t.efforts[effort].toLowerCase()))}
                  />
                  {choice.effort === effort ? <Icon name="check" className={styles.segmentMark} /> : null}
                  <span>{t.efforts[effort]}</span>
                </label>
              ))}
            </div>
            {choice.efforts.length === 1 ? <p className={styles.hint}>{t.onlyDefaultEffort}</p> : null}
          </fieldset>
          ) : null}
          {!noProviders && <p className={styles.note}>{t.note}</p>}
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
