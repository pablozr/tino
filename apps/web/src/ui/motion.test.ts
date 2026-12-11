import { afterEach, describe, expect, it, vi } from "vitest";
import { prefersReducedMotion, scrollBehavior, scrollToAnchor } from "./motion.ts";

function stubMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query === "(prefers-reduced-motion: reduce)" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("motion", () => {
  it("sem matchMedia não reduz", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(prefersReducedMotion()).toBe(false);
    expect(scrollBehavior()).toBe("smooth");
  });

  it("rola suave quando o sistema não pede menos movimento", () => {
    stubMotion(false);
    expect(scrollBehavior()).toBe("smooth");
  });

  it("pula direto com movimento reduzido", () => {
    stubMotion(true);
    expect(prefersReducedMotion()).toBe(true);
    expect(scrollBehavior()).toBe("auto");
  });

  it("leva até a seção com o comportamento certo", () => {
    stubMotion(true);
    const scrollIntoView = vi.fn();
    vi.stubGlobal("document", { getElementById: (id: string) => (id === "secao" ? { scrollIntoView } : null) });
    scrollToAnchor("secao");
    scrollToAnchor("nao-existe");
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto" });
  });
});
