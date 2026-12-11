import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrollToAnchor } from "./motion.ts";

const scrollIntoView = vi.fn();
const focus = vi.fn();
const attrs = new Map<string, string>();
const section = {
  scrollIntoView,
  focus,
  hasAttribute: (name: string) => attrs.has(name),
  setAttribute: (name: string, value: string) => attrs.set(name, value),
};

function stubMotion(reduce: boolean | null) {
  vi.stubGlobal("matchMedia", reduce === null ? undefined : (query: string) => ({ matches: reduce && query === "(prefers-reduced-motion: reduce)" }));
}

beforeEach(() => {
  scrollIntoView.mockReset();
  focus.mockReset();
  attrs.clear();
  vi.stubGlobal("document", { getElementById: (id: string) => (id === "secao" ? section : null) });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("scrollToAnchor", () => {
  it("rola suave quando o sistema não pede menos movimento", () => {
    stubMotion(false);
    scrollToAnchor("secao");
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth" });
  });

  it("pula direto com movimento reduzido", () => {
    stubMotion(true);
    scrollToAnchor("secao");
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto" });
  });

  it("sem matchMedia rola suave", () => {
    stubMotion(null);
    scrollToAnchor("secao");
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth" });
  });

  it("seção inexistente não faz nada", () => {
    stubMotion(true);
    scrollToAnchor("nao-existe");
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it("leva o foco para a seção sem rolar de novo", () => {
    stubMotion(false);
    scrollToAnchor("secao");
    expect(attrs.get("tabindex")).toBe("-1");
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("não mexe no tabindex de quem já tem", () => {
    stubMotion(false);
    attrs.set("tabindex", "0");
    scrollToAnchor("secao");
    expect(attrs.get("tabindex")).toBe("0");
    expect(focus).toHaveBeenCalledOnce();
  });
});
