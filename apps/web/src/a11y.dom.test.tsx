// @vitest-environment happy-dom
// Card 254: checagem automática de acessibilidade (axe-core) em Configurações > Provedores e no seletor aberto.
// Falha com violação séria ou crítica; as menores ficam listadas no PR e na saída do teste.
import type { EnginesResponse } from "@tino/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axe from "axe-core";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeSerious, installFakeCanvas } from "./a11y-check.ts";
import { queryKeys } from "./api/query-keys.ts";
import { SettingsScreen } from "./settings/SettingsScreen.tsx";
import { resetModelChoice } from "./tutor/modelChoice.ts";
import { ModelPicker } from "./tutor/ModelPicker.tsx";

// A lateral e a tela leem a rota pelo hash; aqui a tela aberta é a de Configurações.
vi.mock("./app/useRoute.ts", () => ({ useRoute: () => ({ screen: "settings" }) }));
const flagState = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("./flags.ts", () => ({ flags: flagState }));

type Login = "logged_in" | "not_logged_in" | "unknown";
const all = ["default", "low", "medium", "high"] as const;
/** Catálogo fictício no formato de GET /api/engines. */
const catalog = (claude: Login, codex: Login, codexStatus: "installed" | "not_installed" = "installed"): EnginesResponse["engines"] => [
  { id: "claude", name: "Claude", status: "available", loginStatus: claude, models: [{ id: "claude-sonnet-5-5", efforts: [...all] }] },
  { id: "codex", name: "Codex", status: codexStatus, loginStatus: codex, models: [{ id: "gpt-6.2-sol", efforts: [...all] }] },
];

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // Nada sai para a rede: o que a tela pede já está no cache.
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  installFakeCanvas();
  host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetModelChoice();
});

function render(node: ReactNode, engines: EnginesResponse["engines"]) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } } });
  client.setQueryData(queryKeys.engines, { engines });
  client.setQueryData(queryKeys.enginePreference, { preference: null });
  act(() => root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>));
}

describe("acessibilidade automática (card 254)", () => {
  it.each([
    ["os dois conectados", catalog("logged_in", "logged_in")],
    ["Codex sem login (passo a passo e Conferir login)", catalog("logged_in", "not_logged_in")],
    ["Codex não instalado e Claude sem confirmação", catalog("unknown", "unknown", "not_installed")],
  ])("Configurações > Provedores: %s", async (scene, engines) => {
    render(<SettingsScreen />, engines);
    expect(host.querySelectorAll("li[aria-labelledby]")).toHaveLength(2);
    expect(await axeSerious(scene)).toEqual([]);
  });

  it("seletor aberto na caixa de mensagem", async () => {
    render(<ModelPicker initialOpen />, catalog("logged_in", "logged_in"));
    expect(host.querySelector("[role=dialog]")).not.toBeNull();
    expect(await axeSerious("seletor aberto")).toEqual([]);
  });

  it("o nome do botão do seletor começa pelo texto visível (card 255)", async () => {
    render(<ModelPicker />, catalog("logged_in", "logged_in"));
    const result = await axe.run(document, { runOnly: ["label-content-name-mismatch"] });
    expect(result.passes.map((r) => r.id)).toEqual(["label-content-name-mismatch"]);
    expect([...result.violations, ...result.incomplete].map((r) => r.id)).toEqual([]);
  });
});
