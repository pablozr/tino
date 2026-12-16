// @vitest-environment happy-dom
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installFakeCanvas } from "../a11y-check.ts";
import { LanguageContext } from "../language/language.ts";
import { AboutSection } from "./AboutSection.tsx";

let root: Root;
const releaseUrl = "https://github.com/pablozr/tino/releases/latest";
const status = () => document.querySelector('[role="status"]')?.textContent;
const button = () => document.querySelector("button")!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  installFakeCanvas();
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  document.body.innerHTML = "<main><h1>Configurações</h1><div></div></main>";
  root = createRoot(document.querySelector("main div")!);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () => root.render(<AboutSection />));
}

async function checkAxe() {
  const report = await axe.run(document, {
    rules: { "color-contrast": { enabled: false }, "link-in-text-block": { enabled: false } },
  });
  expect(report.passes.length).toBeGreaterThan(10);
  expect(report.violations.map((v) => v.id)).toEqual([]);
}

it("no navegador mostra só a versão do build", async () => {
  vi.stubGlobal("tinoUpdate", undefined);
  await render();
  expect(import.meta.env.TINO_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  expect(document.body.textContent).toContain("Tino " + import.meta.env.TINO_VERSION);
  expect(button()).toBeNull();
  await checkAxe();
});

it.each([
  ["idle", "O Tino está em dia."],
  ["downloading", "Baixando atualização… Aguarde o Tino avisar quando estiver pronta."],
  ["ready", "Atualização pronta. Para instalar, escolha Sair no ícone do Tino perto do relógio, com esta tela aberta."],
  ["offline", "Sem internet. Verifique a conexão e tente de novo."],
  ["error", "Não foi possível atualizar agora. Tente de novo."],
  ["portable", "Versão 2.0.0 disponível. Baixar na página da versão"],
])("consulta manual com resultado %s", async (state, text) => {
  const portable = state === "portable";
  const checkForUpdates = vi.fn(async () => ({ state, version: "2.0.0", releaseUrl }));
  vi.stubGlobal("tinoUpdate", { getInfo: async () => ({ version: "1.2.3", portable }), checkForUpdates });
  await render();
  expect(document.body.textContent).toContain("Tino 1.2.3");
  expect(document.body.textContent).toContain(portable ? "Zip portátil" : "Instalador");
  expect(checkForUpdates).not.toHaveBeenCalled();
  expect(button().textContent).toBe("Procurar atualização");
  button().focus();
  await act(async () => button().click());
  expect(document.activeElement).toBe(button());
  expect(checkForUpdates).toHaveBeenCalledOnce();
  expect(status()).toContain(text);
  expect(status()).toBe(text);
  expect(document.querySelector("a")?.href).toBe(portable ? releaseUrl : undefined);
  await checkAxe();
});

it("mostra o download em andamento e a atualização pronta quando ele termina", async () => {
  const pending = Promise.withResolvers<unknown>();
  const getStatus = vi.fn(async () => ({ state: "downloading", canRestart: false }));
  const checkForUpdates = vi.fn(() => pending.promise);
  vi.stubGlobal("tinoUpdate", { getInfo: async () => ({ version: "1.2.3", portable: false }), checkForUpdates, getStatus });
  await render();
  button().focus();
  await act(async () => {
    button().click();
    await Promise.resolve();
  });
  expect(status()).toBe("Baixando atualização… Aguarde o Tino avisar quando estiver pronta.");
  expect(button().getAttribute("aria-disabled")).toBe("true");
  getStatus.mockResolvedValue({ state: "ready", canRestart: false });
  await act(async () => {
    pending.resolve({ state: "ready" });
    await Promise.resolve();
  });
  expect(status()).toBe("Atualização pronta. Para instalar, escolha Sair no ícone do Tino perto do relógio, com esta tela aberta.");
  expect(button().getAttribute("aria-disabled")).toBe("false");
  expect(document.activeElement).toBe(button());
});

it("acompanha até o fim um download que já estava correndo quando a pessoa clicou", async () => {
  vi.useFakeTimers();
  try {
    const getStatus = vi.fn().mockResolvedValueOnce({ state: "downloading", canRestart: false })
      .mockResolvedValue({ state: "ready", canRestart: false });
    vi.stubGlobal("tinoUpdate", {
      getInfo: async () => ({ version: "1.2.3", portable: false }),
      checkForUpdates: vi.fn(async () => ({ state: "downloading" })),
      getStatus,
    });
    await render();
    await act(async () => button().click());
    expect(status()).toBe("Baixando atualização… Aguarde o Tino avisar quando estiver pronta.");
    expect(getStatus).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(getStatus).toHaveBeenCalledTimes(2);
    expect(status()).toBe("Atualização pronta. Para instalar, escolha Sair no ícone do Tino perto do relógio, com esta tela aberta.");
  } finally {
    vi.useRealTimers();
  }
});

it("mantém o foco e impede outra consulta até a primeira terminar", async () => {
  let finish!: () => void;
  const checkForUpdates = vi.fn(() => new Promise((resolve) => { finish = () => resolve({ state: "idle" }); }));
  vi.stubGlobal("tinoUpdate", { getInfo: async () => ({ version: "1", portable: false }), checkForUpdates });
  await render();
  button().focus();
  act(() => button().click());
  expect(status()).toContain("Procurando");
  expect(button().getAttribute("aria-disabled")).toBe("true");
  act(() => button().click());
  expect(checkForUpdates).toHaveBeenCalledOnce();
  await act(async () => finish());
  expect(document.activeElement).toBe(button());
  expect(status()).toContain("em dia");
});

it("não abre links de terceiros e permite tentar de novo após falha", async () => {
  const checkForUpdates = vi.fn().mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ state: "portable", version: "2", releaseUrl: "https://example.org" });
  vi.stubGlobal("tinoUpdate", { getInfo: async () => ({ version: "1", portable: true }), checkForUpdates });
  await render();
  for (let i = 0; i < 2; i++) {
    await act(async () => button().click());
    expect(status()).toContain("Não foi possível");
    expect(document.querySelector("a")).toBeNull();
  }
  expect(checkForUpdates).toHaveBeenCalledTimes(2);
});

it("abre cada pasta sem enviar caminhos e preserva o foco", async () => {
  const pending = Promise.withResolvers<boolean>();
  const openStudies = vi.fn(() => pending.promise);
  const openLogs = vi.fn(async () => true);
  vi.stubGlobal("tinoFolders", { openStudies, openLogs });
  await render();
  const buttons = document.querySelectorAll("button");
  const studies = buttons.item(0);
  const logs = buttons.item(1);
  expect(studies.textContent).toBe("Abrir pasta dos estudos");
  expect(logs.textContent).toBe("Abrir pasta de logs");
  studies.focus();
  act(() => studies.click());
  expect(logs.getAttribute("aria-disabled")).toBe("true");
  act(() => logs.click());
  await act(async () => pending.resolve(true));
  expect(document.activeElement).toBe(studies);
  expect(openStudies.mock.calls).toEqual([[]]);
  expect(openLogs).not.toHaveBeenCalled();
  await act(async () => logs.click());
  expect(openLogs.mock.calls).toEqual([[]]);
  await checkAxe();
});

it("anuncia falha da pasta e permite tentar de novo", async () => {
  const openLogs = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("falha")).mockResolvedValue(true);
  vi.stubGlobal("tinoFolders", { openStudies: async () => true, openLogs });
  await render();
  const logs = document.querySelectorAll("button").item(1);
  for (let i = 0; i < 2; i++) {
    await act(async () => logs.click());
    expect(document.querySelector('[role="status"]:last-child')?.textContent).toContain("Não foi possível abrir a pasta");
  }
  await act(async () => logs.click());
  expect(document.body.textContent).not.toContain("Não foi possível abrir a pasta");
});

it.each([
  ["idle", "Tino is up to date."],
  ["downloading", "Downloading the update… Wait for Tino to let you know when it's ready."],
  ["ready", "Update ready. To install it, choose Quit on the Tino icon near the clock while this screen is open."],
  ["offline", "You're offline. Check your connection and try again."],
  ["error", "Couldn't update right now. Try again."],
  ["portable", "Version 2.0.0 is available. Download it from the release page"],
])("em inglês, consulta manual com resultado %s", async (state, text) => {
  const portable = state === "portable";
  vi.stubGlobal("tinoUpdate", {
    getInfo: async () => ({ version: "1.2.3", portable }),
    checkForUpdates: async () => ({ state, version: "2.0.0", releaseUrl }),
  });
  await act(async () => root.render(<LanguageContext value="en"><AboutSection /></LanguageContext>));
  await act(async () => button().click());
  expect(status()).toBe(text);
  expect(document.querySelector("a")?.href).toBe(portable ? releaseUrl : undefined);
});

it("em inglês, mostra versão, atualização e pastas em inglês", async () => {
  vi.stubGlobal("tinoUpdate", {
    getInfo: async () => ({ version: "1.2.3", portable: true }),
    checkForUpdates: async () => ({ state: "portable", version: "2.0.0", releaseUrl }),
  });
  vi.stubGlobal("tinoFolders", { openStudies: async () => false, openLogs: async () => true });
  await act(async () => root.render(<LanguageContext value="en"><AboutSection /></LanguageContext>));
  expect(document.querySelector("h2")?.textContent).toBe("About");
  expect(document.body.textContent).toContain("Portable zip");
  const [check, studies, logs] = document.querySelectorAll("button");
  expect([check, studies, logs].map((item) => item?.textContent)).toEqual(["Check for updates", "Open courses folder", "Open logs folder"]);
  await act(async () => check?.click());
  expect(status()).toBe("Version 2.0.0 is available. Download it from the release page");
  await act(async () => studies?.click());
  expect(document.body.textContent).toContain("Couldn't open the folder. Try again.");
});
