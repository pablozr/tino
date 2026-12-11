/**
 * Zoom pelo teclado: a janela não tem menu (`removeMenu`), e com o menu vão embora os atalhos
 * de zoom do Electron. Aqui eles voltam sem a barra: Ctrl + / Ctrl − / Ctrl 0.
 */

export type ZoomAction = "in" | "out" | "reset";

/** O que interessa do `Electron.Input` de `before-input-event`. */
export interface KeyInput {
  type: string;
  key: string;
  code: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
}

/** O que interessa do `webContents`. */
export interface ZoomableContents {
  on(event: "before-input-event", listener: (event: { preventDefault(): void }, input: KeyInput) => void): unknown;
  getZoomLevel(): number;
  setZoomLevel(level: number): void;
}

// Meio nível por toque, como os papéis zoomIn/zoomOut do menu do Electron.
export const ZOOM_STEP = 0.5;
export const ZOOM_MIN = -3;
export const ZOOM_MAX = 5;

export function zoomAction(input: KeyInput): ZoomAction | null {
  // Alt fora: no Windows, AltGr chega como Ctrl+Alt.
  if (input.type !== "keyDown" || !(input.control || input.meta) || input.alt) return null;
  if (input.key === "=" || input.key === "+" || input.code === "NumpadAdd") return "in";
  if (input.key === "-" || input.code === "NumpadSubtract") return "out";
  if (input.key === "0" || input.code === "Numpad0") return "reset";
  return null;
}

export function nextZoomLevel(level: number, action: ZoomAction): number {
  if (action === "reset") return 0;
  const next = level + (action === "in" ? ZOOM_STEP : -ZOOM_STEP);
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
}

export function attachZoomKeys(contents: ZoomableContents): void {
  contents.on("before-input-event", (event, input) => {
    const action = zoomAction(input);
    if (!action) return;
    event.preventDefault();
    contents.setZoomLevel(nextZoomLevel(contents.getZoomLevel(), action));
  });
}
