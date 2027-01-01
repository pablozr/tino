import { useSyncExternalStore } from "react";
import { z } from "zod";

const themePreferenceSchema = z.enum(["dark", "light", "auto"]);
type ThemePreference = z.infer<typeof themePreferenceSchema>;
type Theme = "dark" | "light";

declare global {
  interface Window {
    tinoTheme?: { set: (preference: ThemePreference) => Promise<unknown> };
  }
}

const storageKey = "tino-theme";
const listeners = new Set<() => void>();
let preference: ThemePreference = "dark";

function systemLight() {
  return globalThis.matchMedia?.("(prefers-color-scheme: light)");
}

/** O tema que está na tela agora, já com o "automático" resolvido. */
export function currentTheme(): Theme {
  if (preference !== "auto") return preference;
  return systemLight()?.matches ? "light" : "dark";
}

function apply() {
  document.documentElement.dataset.theme = currentTheme();
  for (const listener of listeners) listener();
}

export function setTheme(next: ThemePreference) {
  preference = next;
  try {
    localStorage.setItem(storageKey, next);
  } catch {
    // sem armazenamento local, a escolha vale só até fechar
  }
  // Os botões da janela são do Windows: no app instalado, o Electron troca as cores deles.
  void window.tinoTheme?.set(next);
  apply();
}

/** Chamado antes do primeiro desenho, para o app não abrir em um tema e trocar logo depois. */
export function startTheme() {
  try {
    preference = themePreferenceSchema.catch("dark").parse(localStorage.getItem(storageKey));
  } catch {
    preference = "dark";
  }
  void window.tinoTheme?.set(preference);
  systemLight()?.addEventListener("change", apply);
  apply();
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThemePreference() {
  return useSyncExternalStore(subscribeTheme, () => preference, () => preference);
}
