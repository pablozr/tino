// @vitest-environment happy-dom
// Card 288: aviso da atualização automática com a ponte do desktop falsa (o serviço é do card 287).
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { UPDATE_POLL_MS, UpdateNotice } from "./UpdateNotice.tsx";

type UpdateBridge = NonNullable<Window["tinoUpdate"]>;
type DesktopUpdateStatus = Awaited<ReturnType<UpdateBridge["getStatus"]>>;

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  // Como na tela real: o aviso fica no topo do <main>, acima do título da tela.
  const main = document.createElement("main");
  host = document.createElement("div");
  const heading = document.createElement("h1");
  heading.textContent = "Hoje";
  main.append(host, heading);
  document.body.append(main);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
});

function fakeBridge(status: unknown, restart: () => Promise<boolean> = async () => true) {
  return { getStatus: vi.fn(async () => status as DesktopUpdateStatus), restart: vi.fn(restart) } satisfies UpdateBridge;
}

async function render(bridge?: UpdateBridge) {
  await act(async () => root.render(<UpdateNotice bridge={bridge} />));
}

const region = () => host.querySelector('[role="status"]');
const button = () => host.querySelector("button");

async function check(scene: string) {
  const result = await axe.run(document, { rules: { "color-contrast": { enabled: false } } });
  expect(result.passes.length).toBeGreaterThan(5);
  for (const v of result.violations) console.info(`[axe ${scene}] ${v.impact}: ${v.id} ${v.help}`);
  return result.violations.map((v) => `${v.impact}: ${v.id}`);
}

describe("UpdateNotice", () => {
  it("no navegador, sem a ponte, não desenha nada", async () => {
    await render(undefined);
    expect(host.innerHTML).toBe("");
  });

  it.each([["idle"], ["downloading"], ["error"]])("em %s fica silencioso, com a região de status vazia", async (state) => {
    await render(fakeBridge({ state }));
    expect(region()).not.toBeNull();
    expect(region()?.textContent).toBe("");
    expect(button()).toBeNull();
  });

  it("pronta: avisa que o app reabre e atualiza com um clique", async () => {
    const bridge = fakeBridge({ state: "ready", canRestart: true });
    await render(bridge);
    expect(region()?.textContent).toContain("Nova versão do Tino prontaO Tino fecha e abre de novo, já atualizado.");
    const b = button();
    expect(b?.textContent).toBe("Atualizar agora");
    expect(b?.getAttribute("aria-disabled")).toBe("false");
    b?.focus();
    expect(document.activeElement).toBe(b);
    // Enter num <button> vira click no navegador; aqui o click é o mesmo caminho.
    await act(async () => b?.click());
    expect(bridge.restart).toHaveBeenCalledOnce();
    expect(await check("pronta")).toEqual([]);
  });

  it.each([true, false])("pronta: notas da versão abrem fora do app com canRestart=%s", async (canRestart) => {
    await render(fakeBridge({ state: "ready", canRestart }));
    const link = host.querySelector("a");
    expect(link?.textContent).toBe("Ver notas da versão");
    expect(link?.href).toBe("https://github.com/pablozr/tino/releases/latest");
    expect(link?.target).toBe("_blank");
    expect(link?.rel).toBe("noreferrer");
    link?.focus();
    expect(document.activeElement).toBe(link);
  });

  it("pronta em outra tela: abre o Quadro e tenta até o desktop aceitar", async () => {
    vi.useFakeTimers();
    location.hash = "#/hoje";
    const bridge = fakeBridge({ state: "ready", canRestart: false });
    bridge.restart.mockResolvedValueOnce(false);
    await render(bridge);
    await act(async () => button()?.click());
    expect(location.hash).toBe("#/quadro");
    expect(button()?.textContent).toBe("Atualizando…");
    await act(async () => vi.advanceTimersByTimeAsync(1_000));
    expect(bridge.restart).toHaveBeenCalledTimes(2);
  });

  it("pronta, mas o desktop recusa reiniciar: explica e deixa tentar de novo", async () => {
    vi.useFakeTimers();
    await render(fakeBridge({ state: "ready", canRestart: true }, async () => false));
    await act(async () => button()?.click());
    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    expect(region()?.textContent).toContain("Não deu para atualizar agora.");
    expect(button()?.textContent).toBe("Atualizar agora");
  });

  it("Depois fecha o pop-up, que não volta na consulta seguinte", async () => {
    vi.useFakeTimers();
    await render(fakeBridge({ state: "ready", canRestart: true }));
    await act(async () => host.querySelectorAll("button")[1]?.click());
    await act(async () => vi.advanceTimersByTimeAsync(UPDATE_POLL_MS));
    expect(region()?.textContent).toBe("");
  });

  it("zip: mostra a versão e o link https da release", async () => {
    const url = "https://github.com/pablozr/tino/releases/tag/v0.2.0";
    await render(fakeBridge({ state: "portable", version: "0.2.0", releaseUrl: url }));
    expect(region()?.textContent).toContain("Versão 0.2.0 disponível.");
    const a = host.querySelector("a");
    expect(a?.getAttribute("href")).toBe(url);
    expect(a?.getAttribute("rel")).toBe("noreferrer");
    expect(button()?.textContent).toBe("Depois");
    expect(await check("zip")).toEqual([]);
  });

  it.each([
    ["link que não é https", { state: "portable", version: "0.2.0", releaseUrl: "javascript:alert(1)" }],
    ["versão vazia", { state: "portable", version: "", releaseUrl: "https://github.com/pablozr/tino/releases" }],
    ["estado desconhecido", { state: "instalando" }],
    ["resposta nula", null],
  ])("formato inválido (%s) fica silencioso", async (_scene, status) => {
    await render(fakeBridge(status));
    expect(region()?.textContent).toBe("");
  });

  it("ponte que rejeita fica silenciosa", async () => {
    const bridge: UpdateBridge = { getStatus: () => Promise.reject(new Error("ipc")), restart: async () => false };
    await render(bridge);
    expect(region()?.textContent).toBe("");
  });

  it("consulta de novo a cada minuto e quando a janela volta ao foco", async () => {
    vi.useFakeTimers();
    const bridge = fakeBridge({ state: "idle" });
    await render(bridge);
    expect(bridge.getStatus).toHaveBeenCalledTimes(1);
    bridge.getStatus.mockResolvedValue({ state: "ready", canRestart: true });
    await act(async () => vi.advanceTimersByTime(UPDATE_POLL_MS));
    expect(bridge.getStatus).toHaveBeenCalledTimes(2);
    expect(region()?.textContent).toContain("Nova versão do Tino pronta");
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(bridge.getStatus).toHaveBeenCalledTimes(3);
  });
});

it("em inglês, traduz a atualização pronta, o bloqueio durante a sessão e a versão portátil", async () => {
  const renderEnglish = (bridge: UpdateBridge) =>
    act(async () => root.render(<LanguageContext value="en"><UpdateNotice key={Math.random()} bridge={bridge} /></LanguageContext>));
  await renderEnglish(fakeBridge({ state: "ready", canRestart: false }));
  expect(region()?.textContent).toContain("A new version of Tino is ready");
  expect(button()?.textContent).toBe("Update now");
  await renderEnglish(fakeBridge({ state: "portable", version: "0.3.0", releaseUrl: "https://example.com/r" }));
  expect(region()?.textContent).toBe("Version 0.3.0 is available.Download it from the release pageLater");
});
