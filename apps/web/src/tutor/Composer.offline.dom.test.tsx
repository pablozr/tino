// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { Composer } from "./Composer.tsx";
import { tutorMessages } from "./messages.ts";

const flags = vi.hoisted(() => ({ enginePicker: true }));
vi.mock("../flags.ts", () => ({ flags }));
vi.mock("../settings/providerLogin.ts", () => ({ useProviderLogin: () => ({ state: "conectado" }) }));
vi.mock("./useSendBlock.ts", () => ({ useSendBlock: () => null }));
vi.mock("./ModelPicker.tsx", () => ({ ModelPicker: () => null }));

let root: Root;
const send = vi.fn();
const stop = vi.fn();

beforeEach(() => {
  flags.enginePicker = true;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function open(running = false, language: "pt" | "en" = "pt") {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  act(() => root.render(
    <LanguageContext value={language}>
      <Composer initialDraft="" running={running} onSend={send} onStop={stop} />
    </LanguageContext>,
  ));
  return (connected: boolean) => {
    online.mockReturnValue(connected);
    act(() => { window.dispatchEvent(new Event(connected ? "online" : "offline")); });
  };
}

it.each([false, true])("abre offline, preserva o texto e só envia a pedido (seletor: %s)", (picker) => {
  flags.enginePicker = picker;
  const connect = open();
  const field = document.querySelector("textarea")!;
  const button = document.querySelector<HTMLButtonElement>('[aria-label="Enviar"]')!;
  const warning = "Sem internet. Você pode continuar escrevendo e enviar quando a conexão voltar.";
  expect(document.getElementById(field.getAttribute("aria-describedby")!)?.textContent).toBe(warning);
  const draft = "Como comparar duas frações?";
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, draft);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(button.disabled).toBe(true);
  act(() => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  expect(send).not.toHaveBeenCalled();
  connect(true);
  expect(document.body.textContent).not.toContain(warning);
  expect(button.disabled).toBe(false);
  connect(false);
  expect(document.body.textContent).toContain(warning);
  expect(button.disabled).toBe(true);
  connect(true);
  expect(field.value).toBe(draft);
  expect(send).not.toHaveBeenCalled();
  act(() => button.click());
  expect(send.mock.calls).toEqual([[draft]]);
});

it("mantém Parar disponível sem internet durante uma resposta", () => {
  open(true);
  act(() => document.querySelector<HTMLButtonElement>('[aria-label="Parar"]')!.click());
  expect(stop).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalled();
});

it("em inglês mostra o aviso offline, o campo e o botão de enviar em inglês", () => {
  open(false, "en");
  const field = document.querySelector("textarea")!;
  expect(document.getElementById(field.getAttribute("aria-describedby")!)?.textContent).toBe(tutorMessages.en.composer.offline);
  expect(tutorMessages.en.composer.offline).toContain("keep writing and send when the connection is back.");
  expect(field.getAttribute("aria-label")).toBe("Message");
  expect(field.getAttribute("placeholder")).toBe("Say what you want to study or paste a link");
  expect(document.querySelector<HTMLButtonElement>('[aria-label="Send"]')).toBeTruthy();
});
