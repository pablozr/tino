import { useSyncExternalStore } from "react";
import { z } from "zod";
import church from "./art/church.webp";
import hokusai from "./art/hokusai.webp";
import monet from "./art/monet.webp";
import pourville from "./art/pourville.webp";
import serraDark from "./art/serra-dark.webp";
import serraLight from "./art/serra-light.webp";
import { currentTheme } from "./theme.ts";

const backdropSchema = z.enum(["serra", "church", "hokusai", "monet", "pourville", "own", "none"]);
type Backdrop = z.infer<typeof backdropSchema>;

const choiceKey = "tino-backdrop";
const ownKey = "tino-backdrop-image";
const floatingQuery = "(min-width: 1000px) and (min-height: 700px)";
const listeners = new Set<() => void>();
// Um objeto novo a cada troca: é ele que avisa o React.
let state: { choice: Backdrop; own: string | null } = { choice: "serra", own: null };

function update(next: typeof state) {
  state = next;
  for (const listener of listeners) listener();
}

export function setBackdrop(choice: Backdrop) {
  update({ ...state, choice });
  try {
    localStorage.setItem(choiceKey, choice);
  } catch {
    // sem armazenamento local, a escolha vale só até fechar
  }
}

/** Guarda e usa a imagem do usuário. Se ela não couber no armazenamento, lança e o fundo não muda. */
export function setOwnImage(dataUrl: string) {
  localStorage.setItem(ownKey, dataUrl);
  state = { ...state, own: dataUrl };
  setBackdrop("own");
}

export function removeOwnImage() {
  try {
    localStorage.removeItem(ownKey);
  } catch {
    // sem armazenamento local não há o que apagar
  }
  state = { ...state, own: null };
  setBackdrop("serra");
}

/** Chamado antes do primeiro desenho, como o tema. */
export function startBackdrop() {
  try {
    const own = localStorage.getItem(ownKey);
    const choice = backdropSchema.catch("serra").parse(localStorage.getItem(choiceKey));
    state = { own, choice: choice === "own" && !own ? "serra" : choice };
  } catch {
    state = { choice: "serra", own: null };
  }
}

/** O endereço da imagem no tema atual, ou `null` sem fundo. */
export function backdropUrl({ choice, own }: typeof state, theme: ReturnType<typeof currentTheme>): string | null {
  if (choice === "own") return own;
  if (choice === "none") return null;
  if (choice === "serra") return theme === "light" ? serraLight : serraDark;
  return { church, hokusai, monet, pourville }[choice];
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBackdrop() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

function subscribeFloating(listener: () => void) {
  const media = globalThis.matchMedia?.(floatingQuery);
  media?.addEventListener("change", listener);
  listeners.add(listener);
  return () => {
    media?.removeEventListener("change", listener);
    listeners.delete(listener);
  };
}

/** Com fundo e janela folgada, a tela Hoje vira cartões soltos sobre a imagem; sem isso, um painel só. */
export function useFloatingCards() {
  return useSyncExternalStore(
    subscribeFloating,
    () => state.choice !== "none" && (globalThis.matchMedia?.(floatingQuery).matches ?? false),
    () => false,
  );
}
