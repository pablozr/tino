import type { EnginePreferenceResponse, EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../api/query-keys.ts";
import { LanguageContext } from "../language/language.ts";
import { Composer } from "./Composer.tsx";
import { adoptSaved, choose, chosenInSession, modelName, resetModelChoice, resolveChoice, useModelChoice } from "./modelChoice.ts";
import { tutorMessages } from "./messages.ts";
import { ModelPicker, providerOptions, shouldSave } from "./ModelPicker.tsx";

const flagState = vi.hoisted(() => ({ enginePicker: false }));
vi.mock("../flags.ts", () => ({ flags: flagState }));

afterEach(() => {
  flagState.enginePicker = false;
  resetModelChoice();
});

type Engines = EnginesResponse["engines"];

type Saved = EnginePreferenceResponse["preference"];

/** `saved` é a resposta de GET /api/engines/preference; "pendente" simula a leitura ainda em curso. */
function wrap(node: React.ReactNode, engines?: Engines, saved: Saved | "pendente" = null, language: "pt" | "en" = "pt") {
  const client = new QueryClient();
  if (engines) client.setQueryData(queryKeys.engines, { engines });
  if (saved !== "pendente") client.setQueryData(queryKeys.enginePreference, { preference: saved });
  return renderToStaticMarkup(
    <LanguageContext value={language}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </LanguageContext>,
  );
}

const all = ["default", "low", "medium", "high"] as const;
const composer = () => <Composer initialDraft="" running={false} onSend={() => {}} onStop={() => {}} />;
/** Catálogo fictício no formato de GET /api/engines (card 219), com o piloto do Codex ativo salvo pedido (card 250). */
const catalog = (codex: "installed" | "not_installed" = "installed", pilot: boolean | "ausente" = true): Engines => [
  {
    id: "claude",
    name: "Claude",
    status: "available",
    loginStatus: "logged_in",
    models: [
      { id: "claude-sonnet-5-5", efforts: [...all] },
      { id: "opus", efforts: ["default"] },
    ],
  },
  {
    id: "codex",
    name: "Codex",
    status: codex,
    loginStatus: "logged_in",
    ...(pilot === "ausente" ? {} : { pilot }),
    models: [
      { id: "gpt-6.2-sol", efforts: [...all] },
      { id: "gpt-6.2-astra", efforts: [...all] },
    ],
  },
];

describe("seletor na caixa de mensagem", () => {
  it("flag desligada: a caixa fica igual, sem seletor", () => {
    const html = wrap(composer(), catalog());
    expect(html).not.toContain("aria-haspopup");
    expect(html).not.toContain("Provedor");
  });

  it("flag ligada: botão compacto com provedor, primeiro modelo do catálogo e o primeiro esforço dele", () => {
    flagState.enginePicker = true;
    const html = wrap(composer(), catalog());
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Claude Sonnet 5.5 · Padrão, provedor e modelo"');
    expect(html).not.toContain('role="dialog"');
    expect(html).toContain('role="status"');
  });

  it("antes do catálogo chegar, o botão mostra só o provedor", () => {
    const html = wrap(<ModelPicker initialOpen />);
    expect(html).toContain('aria-label="Claude, carregando os modelos, provedor e modelo"');
    expect(html).toContain("Carregando os modelos");
    expect(html).not.toContain(">Modelo</legend>");
  });

  it("aberto: provedor, modelos e esforços do catálogo, com a escolha atual marcada", () => {
    const html = wrap(<ModelPicker initialOpen />, catalog());
    expect(html).toContain('aria-expanded="true"');
    expect(html).toMatch(/aria-controls="([^"]+)"[\s\S]*id="\1" role="dialog" aria-label="Provedor, modelo e esforço"/);
    for (const legend of ["Provedor", "Modelo", "Esforço"]) expect(html).toContain(`>${legend}</legend>`);
    expect(html).toMatch(/checked="" value="claude"/);
    expect(html).toMatch(/checked="" value="claude-sonnet-5-5"/);
    expect(html).toMatch(/checked="" value="default"/);
    for (const name of ["Sonnet 5.5", "Opus", "Padrão", "Baixo", "Médio", "Alto"]) expect(html).toContain(`>${name}</span>`);
    expect(html).toContain("ainda responde com o Claude");
  });

  it("Codex não instalado fica desativado, com o motivo em texto", () => {
    const html = wrap(<ModelPicker initialOpen />, catalog("not_installed"));
    expect(html).toMatch(/disabled="" name="[^"]+" value="codex"/);
    expect(html).toContain("Não instalado");
  });

  it("a escolha aparece no botão", () => {
    choose({ provider: "codex" });
    choose({ effort: "high" });
    const html = wrap(<ModelPicker />, catalog());
    expect(html).toContain('aria-label="Codex GPT-6.2 Sol · Alto, provedor e modelo"');
  });

  it("marca oficial no botão e em cada provedor do menu, sem ser lida pelo leitor de tela", () => {
    const closed = wrap(<ModelPicker />, catalog());
    expect(closed).toMatch(/<button[^>]*>.*data-logo="claude"/);
    const open = wrap(<ModelPicker initialOpen />, catalog());
    expect(open.match(/data-logo="claude"/g)).toHaveLength(2);
    expect(open).toContain('data-logo="codex"');
    expect(open).not.toMatch(/<svg(?![^>]*aria-hidden="true")[^>]*data-logo/);
  });

  it("uma marca de seleção em cada grupo, só no item escolhido", () => {
    const html = wrap(<ModelPicker initialOpen />, catalog());
    const labels = html.split("<label").slice(1).map((chunk) => chunk.slice(0, chunk.indexOf("</label>")));
    expect(labels).toHaveLength(8); // 2 provedores + 2 modelos do Claude + 4 esforços
    // O ícone de check é o único traço (stroke) dentro dos itens; as marcas dos provedores são preenchidas.
    for (const label of labels) expect(/stroke="currentColor"/.test(label)).toBe(/checked=""/.test(label));
    expect(labels.filter((label) => /checked=""/.test(label))).toHaveLength(3);
  });

  it("modelo só com o esforço padrão: um segmento e a explicação", () => {
    choose({ model: "opus" });
    const html = wrap(<ModelPicker initialOpen />, catalog());
    expect(html).toContain("Este modelo só tem o esforço padrão.");
    expect(html).not.toContain('value="high"');
  });

  it("providerOptions: sem resposta do servidor, só o Claude", () => {
    expect(providerOptions(undefined, "pt").map((item) => item.id)).toEqual(["claude"]);
    expect(providerOptions(catalog(), "pt").map((item) => item.disabled)).toEqual([false, false]);
  });

  it("Claude sem a CLI mostra Não instalado, mas segue escolhível como padrão (card 248)", () => {
    const options = providerOptions([
      { id: "claude", name: "Claude", status: "not_installed" },
      { id: "codex", name: "Codex", status: "not_installed" },
    ], "pt");
    expect(options.map((item) => item.note)).toEqual(["Não instalado", "Não instalado"]);
    expect(options.map((item) => item.disabled)).toEqual([false, true]);
  });
});

describe("escolha lembrada pelo servidor (card 228)", () => {
  const sonnetAlto: Saved = { engineId: "claude", modelId: "claude-sonnet-5-5", effort: "high" };

  it("enquanto a preferência salva não chega, o botão não pisca o padrão", () => {
    flagState.enginePicker = true;
    const html = wrap(<ModelPicker />, catalog(), "pendente");
    expect(html).toContain('aria-label="Claude, carregando os modelos, provedor e modelo"');
  });

  it("a preferência salva vira a escolha do seletor", () => {
    flagState.enginePicker = true;
    adoptSaved({ engineId: "codex", modelId: "gpt-6.2-astra", effort: "medium" });
    const html = wrap(<ModelPicker />, catalog(), { engineId: "codex", modelId: "gpt-6.2-astra", effort: "medium" });
    expect(html).toContain('aria-label="Codex GPT-6.2 Astra · Médio, provedor e modelo"');
    expect(chosenInSession()).toBe(false);
  });

  it("modelo salvo que saiu do catálogo cai no padrão do provedor, sem erro", () => {
    flagState.enginePicker = true;
    adoptSaved({ engineId: "claude", modelId: "claude-antigo-4-0", effort: "low" });
    const html = wrap(<ModelPicker />, catalog(), null);
    expect(html).toContain('aria-label="Claude Sonnet 5.5 · Baixo, provedor e modelo"');
  });

  it("a escolha feita nesta sessão não é trocada pela preferência que chega depois", () => {
    choose({ provider: "codex" });
    adoptSaved(sonnetAlto);
    expect(chosenInSession()).toBe(true);
    const html = renderToStaticMarkup(<Probe />);
    expect(html).toBe("codex");
  });

  it("sem preferência salva, fica o padrão", () => {
    adoptSaved(null);
    expect(renderToStaticMarkup(<Probe />)).toBe("claude");
    expect(chosenInSession()).toBe(false);
  });
});

function Probe() {
  return <>{useModelChoice().provider}</>;
}

describe("resolveChoice", () => {
  const wish = (provider: "claude" | "codex", model: string | null, effort: "default" | "low" | "medium" | "high" | null) => ({ provider, model, effort });

  it("trocar de provedor leva ao primeiro modelo dele e mantém o esforço pedido", () => {
    choose({ effort: "low" });
    choose({ provider: "codex" });
    expect(wrap(<ModelPicker />, catalog())).toContain("Codex GPT-6.2 Sol · Baixo, provedor e modelo");
  });

  it("modelo fora do catálogo cai no primeiro; esforço que o modelo não tem cai no primeiro dele", () => {
    const choice = resolveChoice(wish("claude", "claude-nao-existe", "high"), catalog());
    expect(choice.model?.id).toBe("claude-sonnet-5-5");
    expect(choice.effort).toBe("high");
    expect(resolveChoice(wish("claude", "opus", "high"), catalog()).effort).toBe("default");
  });

  it("provedor não instalado volta ao Claude", () => {
    expect(resolveChoice(wish("codex", null, null), catalog("not_installed")).provider).toBe("claude");
  });

  it("Codex sem o piloto ativo volta ao Claude (card 250)", () => {
    expect(resolveChoice(wish("codex", null, null), catalog("installed", false)).provider).toBe("claude");
    expect(resolveChoice(wish("codex", null, null), catalog("installed", "ausente")).provider).toBe("claude");
  });

  it("sem catálogo, nada de modelo nem esforço", () => {
    expect(resolveChoice(wish("codex", null, null), undefined)).toMatchObject({ provider: "codex", model: null, effort: null });
  });
});

describe("modelName", () => {
  it("encurta os ids do catálogo", () => {
    expect(modelName("claude-sonnet-5-5", "pt")).toBe("Sonnet 5.5");
    expect(modelName("gpt-6.2-astra", "pt")).toBe("GPT-6.2 Astra");
    expect(modelName("claude-opus-5", "pt")).toBe("Opus 5");
    expect(modelName("claude-haiku-4-5-20251001", "pt")).toBe("Haiku 4.5");
    expect(modelName("gpt-5.5", "pt")).toBe("GPT-5.5");
    expect(modelName("haiku", "pt")).toBe("Haiku");
    expect(modelName("default", "pt")).toBe("Padrão do Claude");
    expect(modelName("claude-3-7-sonnet-latest", "pt")).toBe("claude-3-7-sonnet-latest");
  });
});

describe("Codex sem o piloto ativo (card 250)", () => {
  it("instalado, mas sem piloto: desativado, com selo e explicação", () => {
    flagState.enginePicker = true;
    const html = wrap(<ModelPicker initialOpen />, catalog("installed", false));
    expect(html).toMatch(/disabled="" name="[^"]+" value="codex"/);
    expect(html).toContain(">Em teste</span>");
    expect(html).toContain(tutorMessages.pt.picker.pilotOff);
  });

  it("servidor sem o campo pilot conta como piloto desligado", () => {
    expect(providerOptions(catalog("installed", "ausente"), "pt").map((item) => [item.disabled, item.note])).toEqual([
      [false, null],
      [true, "Em teste"],
    ]);
  });

  it("com o piloto ativo, o Codex é escolhível e a explicação some", () => {
    flagState.enginePicker = true;
    const html = wrap(<ModelPicker initialOpen />, catalog());
    expect(html).not.toMatch(/disabled="" name="[^"]+" value="codex"/);
    expect(html).not.toContain(tutorMessages.pt.picker.pilotOff);
  });

  it("não instalado continua com o motivo de instalação, sem a explicação do piloto", () => {
    flagState.enginePicker = true;
    const html = wrap(<ModelPicker initialOpen />, catalog("not_installed", false));
    expect(html).toContain("Não instalado");
    expect(html).not.toContain(tutorMessages.pt.picker.pilotOff);
  });
});

describe("gravação da preferência (card 249)", () => {
  it("uma escolha completa no painel (provedor, modelo, esforço) gera uma gravação só, ao fechar", () => {
    const saved = "claude|claude-sonnet-5-5|default";
    const clicks = ["codex|gpt-6.2-sol|default", "codex|gpt-6.2-astra|default", "codex|gpt-6.2-astra|high"];
    // Painel aberto: cada clique muda a escolha, mas nada é gravado.
    expect(clicks.map((key) => shouldSave(true, key, saved))).toEqual([false, false, false]);
    // Fechou: grava a escolha final uma vez; depois de gravada, não grava de novo.
    expect(shouldSave(false, "codex|gpt-6.2-astra|high", saved)).toBe(true);
    expect(shouldSave(false, "codex|gpt-6.2-astra|high", "codex|gpt-6.2-astra|high")).toBe(false);
  });

  it("fechar sem mudar nada, ou sem escolha na sessão, não grava", () => {
    expect(shouldSave(false, "claude|claude-sonnet-5-5|default", "claude|claude-sonnet-5-5|default")).toBe(false);
    expect(shouldSave(false, null, null)).toBe(false);
  });
});

describe("seletor em inglês", () => {
  it("o botão compacto e o painel mostram provedor, modelos e esforços em inglês", () => {
    flagState.enginePicker = true;
    expect(wrap(composer(), catalog(), null, "en")).toContain('aria-label="Claude Sonnet 5.5 · Default, provider and model"');
    const html = wrap(<ModelPicker initialOpen />, catalog(), null, "en");
    expect(html).toContain('aria-label="Provider, model and effort"');
    for (const legend of ["Provider", "Model", "Effort"]) expect(html).toContain(`>${legend}</legend>`);
    for (const name of ["Sonnet 5.5", "Opus", "Default", "Low", "Medium", "High"]) expect(html).toContain(`>${name}</span>`);
    expect(html).toContain("configured Claude");
    expect(html).not.toContain("Provedor");
    expect(html).not.toContain("Esforço");
  });

  it("antes do catálogo e sem provedores, os avisos ficam em inglês", () => {
    const loading = wrap(<ModelPicker initialOpen />, undefined, null, "en").replaceAll("&#x27;", "'");
    expect(loading).toContain('aria-label="Claude, loading models, provider and model"');
    expect(loading).toContain("Loading models…");
    const none = wrap(<ModelPicker initialOpen />, [], null, "en").replaceAll("&#x27;", "'");
    expect(none).toContain("No provider available to choose a model. Check the installation and your sign-in.");
    expect(none).toContain(">Set up providers</a>");
    expect(none).toContain('aria-label="Claude, no providers available, provider and model"');
  });

  it("motivos de indisponibilidade, explicação do piloto e nome padrão em inglês", () => {
    expect(providerOptions([{ id: "claude", name: "Claude", status: "not_installed" }], "en").map((item) => item.note)).toEqual(["Not installed"]);
    expect(modelName("default", "en")).toBe("Claude default");
    const notInstalled = wrap(<ModelPicker initialOpen />, catalog("not_installed"), null, "en");
    expect(notInstalled).toContain("Not installed");
    expect(notInstalled).not.toContain("Não instalado");
    flagState.enginePicker = true;
    const pilot = wrap(<ModelPicker initialOpen />, catalog("installed", false), null, "en").replaceAll("&#x27;", "'");
    expect(pilot).toContain(">In testing</span>");
    expect(pilot).toContain(tutorMessages.en.picker.pilotOff);
    expect(pilot).not.toContain("Em teste");
    expect(pilot).not.toContain(tutorMessages.pt.picker.pilotOff);
  });

  it("modelo só com o esforço padrão avisa em inglês", () => {
    choose({ model: "opus" });
    const html = wrap(<ModelPicker initialOpen />, catalog(), null, "en");
    expect(html).toContain("This model only has the default effort.");
    expect(html).not.toContain("Este modelo só tem");
  });
});
