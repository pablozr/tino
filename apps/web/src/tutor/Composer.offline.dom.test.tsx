// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Composer } from "./Composer.tsx";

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

function open(running = false) {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  act(() => root.render(<Composer initialDraft="" running={running} onSend={send} onStop={stop} />));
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
