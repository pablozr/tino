// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startBackdrop } from "../appearance/backdrop.ts";
import { readOwnImage } from "../appearance/own-image.ts";
import { BackdropPicker } from "./BackdropPicker.tsx";

// O happy-dom não decodifica imagens nem desenha em canvas.
vi.mock("../appearance/own-image.ts", () => ({ readOwnImage: vi.fn() }));

const photo = "data:image/jpeg;base64,AAAA";
let host: HTMLElement;
let unmount = () => {};

const checked = () => host.querySelector<HTMLInputElement>("input:checked")?.value;
const button = (name: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === name);

async function send() {
  const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
  Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], "foto.jpg")] });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
}

beforeEach(() => {
  localStorage.clear();
  startBackdrop();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  act(() => root.render(<BackdropPicker />));
});

afterEach(() => {
  unmount();
  localStorage.clear();
  startBackdrop();
});

it("troca o fundo ao escolher uma miniatura", () => {
  expect(checked()).toBe("serra");
  act(() => host.querySelector<HTMLInputElement>('input[value="none"]')!.click());
  expect(checked()).toBe("none");
  expect(localStorage.getItem("tino-backdrop")).toBe("none");
});

it("usa a imagem enviada, e a remoção volta para a serra", async () => {
  vi.mocked(readOwnImage).mockResolvedValue(photo);
  await send();
  expect(checked()).toBe("own");
  expect(host.querySelector(`img[src="${photo}"]`)).not.toBeNull();
  act(() => button("Remover minha imagem")!.click());
  expect(checked()).toBe("serra");
  expect(localStorage.getItem("tino-backdrop-image")).toBeNull();
});

it("avisa quando o arquivo não serve e mantém o fundo; a próxima imagem boa limpa o aviso", async () => {
  vi.mocked(readOwnImage).mockRejectedValueOnce(new Error("não é imagem"));
  await send();
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Não deu para usar essa imagem");
  expect(checked()).toBe("serra");
  vi.mocked(readOwnImage).mockResolvedValue(photo);
  await send();
  expect(host.querySelector("[role=alert]")).toBeNull();
});
