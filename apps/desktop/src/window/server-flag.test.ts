import { describe, expect, it } from "vitest";
import { urlForServerState } from "./server-flag";

const page = "app://tino/index.html?port=47821#/quadro";

describe("urlForServerState", () => {
  it("em port-busy marca a página e mantém a porta e a rota", () => {
    expect(urlForServerState(page, "port-busy")).toBe("app://tino/index.html?port=47821&server=port-busy#/quadro");
  });

  it("não recarrega se a página já está marcada ou se nada mudou", () => {
    const busy = "app://tino/index.html?port=47821&server=port-busy#/quadro";
    expect(urlForServerState(busy, "port-busy")).toBeNull();
    expect(urlForServerState(busy, "starting")).toBeNull();
    expect(urlForServerState(busy, "crashed")).toBeNull();
    expect(urlForServerState(page, "ready")).toBeNull();
    expect(urlForServerState(page, "starting")).toBeNull();
  });

  it("quando o servidor volta, tira a marca", () => {
    const busy = "app://tino/index.html?port=47821&server=port-busy#/quadro";
    expect(urlForServerState(busy, "ready")).toBe(page);
    expect(urlForServerState(busy, "reused")).toBe(page);
  });

  it("funciona com o web de desenvolvimento em http", () => {
    expect(urlForServerState("http://localhost:5173/?port=50001", "port-busy")).toBe("http://localhost:5173/?port=50001&server=port-busy");
  });
});
