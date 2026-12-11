import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrollToAnchor } from "./motion.ts";

const scrollIntoView = vi.fn();

function stubMotion(reduce: boolean | null) {
  vi.stubGlobal("matchMedia", reduce === null ? undefined : (query: string) => ({ matches: reduce && query === "(prefers-reduced-motion: reduce)" }));
}

beforeEach(() => {
  scrollIntoView.mockReset();
  vi.stubGlobal("document", { getElementById: (id: string) => (id === "secao" ? { scrollIntoView } : null) });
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
  });
});
