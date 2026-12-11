import { describe, expect, it } from "vitest";
import { attachZoomKeys, nextZoomLevel, ZOOM_MAX, ZOOM_MIN, zoomAction } from "./zoom-keys";

type KeyInput = Parameters<typeof zoomAction>[0];

const key = (key: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  type: "keyDown",
  key,
  code: "",
  control: true,
  meta: false,
  alt: false,
  ...extra,
});

function fakeContents() {
  let level = 0;
  let listener: ((event: { preventDefault(): void }, input: KeyInput) => void) | undefined;
  const contents = {
    on: (_event: "before-input-event", fn: typeof listener) => {
      listener = fn;
    },
    getZoomLevel: () => level,
    setZoomLevel: (next: number) => {
      level = next;
    },
  };
  attachZoomKeys(contents);
  return {
    press(input: KeyInput) {
      let prevented = false;
      listener?.({ preventDefault: () => (prevented = true) }, input);
      return prevented;
    },
    level: () => level,
  };
}

describe("zoomAction", () => {
  it("reconhece Ctrl + / Ctrl − / Ctrl 0, inclusive no teclado numérico", () => {
    expect(zoomAction(key("="))).toBe("in");
    expect(zoomAction(key("+"))).toBe("in");
    expect(zoomAction(key("+", { code: "NumpadAdd" }))).toBe("in");
    expect(zoomAction(key("-"))).toBe("out");
    expect(zoomAction(key("-", { code: "NumpadSubtract" }))).toBe("out");
    expect(zoomAction(key("0"))).toBe("reset");
    expect(zoomAction(key("0", { code: "Numpad0" }))).toBe("reset");
  });

  it("ignora sem Ctrl, com AltGr, ao soltar a tecla e outras teclas", () => {
    expect(zoomAction(key("=", { control: false }))).toBeNull();
    expect(zoomAction(key("=", { alt: true }))).toBeNull();
    expect(zoomAction(key("=", { type: "keyUp" }))).toBeNull();
    expect(zoomAction(key("k"))).toBeNull();
  });
});

describe("nextZoomLevel", () => {
  it("anda meio nível e para nos limites", () => {
    expect(nextZoomLevel(0, "in")).toBe(0.5);
    expect(nextZoomLevel(0, "out")).toBe(-0.5);
    expect(nextZoomLevel(ZOOM_MAX, "in")).toBe(ZOOM_MAX);
    expect(nextZoomLevel(ZOOM_MIN, "out")).toBe(ZOOM_MIN);
    expect(nextZoomLevel(2.5, "reset")).toBe(0);
  });
});

describe("attachZoomKeys", () => {
  it("aumenta, diminui e volta ao normal no webContents, segurando a tecla", () => {
    const win = fakeContents();
    expect(win.press(key("="))).toBe(true);
    expect(win.press(key("="))).toBe(true);
    expect(win.level()).toBe(1);
    win.press(key("-"));
    expect(win.level()).toBe(0.5);
    win.press(key("0"));
    expect(win.level()).toBe(0);
  });

  it("deixa passar as outras teclas para a página", () => {
    const win = fakeContents();
    expect(win.press(key("k"))).toBe(false);
    expect(win.press(key("=", { control: false }))).toBe(false);
    expect(win.level()).toBe(0);
  });
});
