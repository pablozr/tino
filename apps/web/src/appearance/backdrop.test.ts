// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { backdropUrl, removeOwnImage, setBackdrop, setOwnImage, startBackdrop, useBackdrop } from "./backdrop.ts";

const photo = "data:image/jpeg;base64,AAAA";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  startBackdrop();
});

/** O que a tela recebe agora. */
function current() {
  let state: ReturnType<typeof useBackdrop> | undefined;
  function Probe() {
    state = useBackdrop();
    return null;
  }
  const root = createRoot(document.createElement("div"));
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  act(() => root.render(createElement(Probe)));
  act(() => root.unmount());
  return state!;
}

it("abre na serra quando nada foi escolhido, o valor não vale ou a imagem própria sumiu", () => {
  for (const saved of [null, "praia", "own"]) {
    if (saved) localStorage.setItem("tino-backdrop", saved);
    startBackdrop();
    expect(current()).toEqual({ choice: "serra", own: null });
  }
});

it("lembra a escolha na próxima abertura", () => {
  setBackdrop("none");
  startBackdrop();
  expect(current().choice).toBe("none");
});

it("guarda a imagem do usuário e volta para a serra quando ela é removida", () => {
  setOwnImage(photo);
  startBackdrop();
  expect(current()).toEqual({ choice: "own", own: photo });
  removeOwnImage();
  startBackdrop();
  expect(current()).toEqual({ choice: "serra", own: null });
});

it("não muda o fundo quando a imagem não cabe no armazenamento", () => {
  setBackdrop("monet");
  vi.stubGlobal("localStorage", {
    setItem() {
      throw new Error("cheio");
    },
  });
  expect(() => setOwnImage(photo)).toThrow("cheio");
  expect(current()).toEqual({ choice: "monet", own: null });
});

it("troca a serra com o tema e não tem imagem em Sem fundo", () => {
  expect(backdropUrl({ choice: "serra", own: null }, "dark")).not.toBe(backdropUrl({ choice: "serra", own: null }, "light"));
  expect(backdropUrl({ choice: "own", own: photo }, "dark")).toBe(photo);
  expect(backdropUrl({ choice: "none", own: photo }, "dark")).toBeNull();
});
