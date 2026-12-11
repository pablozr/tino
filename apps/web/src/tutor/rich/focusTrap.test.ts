import { describe, expect, it } from "vitest";
import { trapTarget } from "./focusTrap.ts";

describe("trapTarget", () => {
  it("com um só controle, Tab e Shift+Tab ficam nele", () => {
    expect(trapTarget(["fechar"], "fechar", false)).toBe("fechar");
    expect(trapTarget(["fechar"], "fechar", true)).toBe("fechar");
  });

  it("da última parada volta à primeira; do meio, segue o navegador", () => {
    expect(trapTarget(["a", "b", "c"], "c", false)).toBe("a");
    expect(trapTarget(["a", "b", "c"], "b", false)).toBeNull();
  });

  it("Shift+Tab da primeira vai à última", () => {
    expect(trapTarget(["a", "b", "c"], "a", true)).toBe("c");
    expect(trapTarget(["a", "b", "c"], "b", true)).toBeNull();
  });

  it("foco fora das paradas entra pela ponta certa", () => {
    expect(trapTarget(["a", "b"], null, false)).toBe("a");
    expect(trapTarget(["a", "b"], "fora", true)).toBe("b");
  });

  it("sem paradas não mexe", () => {
    expect(trapTarget([], null, false)).toBeNull();
  });
});
