import { describe, expect, it } from "vitest";
import { isInsideApp, isOpenableExternally } from "./navigation-policy";

describe("isInsideApp", () => {
  it("aceita só o mesmo esquema e host", () => {
    expect(isInsideApp("app://tino/index.html#/orientador", "app://tino/index.html")).toBe(true);
    expect(isInsideApp("app://outro/index.html", "app://tino/index.html")).toBe(false);
    expect(isInsideApp("https://tino/index.html", "app://tino/index.html")).toBe(false);
    expect(isInsideApp("http://localhost:5173/x", "http://localhost:5173")).toBe(true);
    expect(isInsideApp("http://localhost:5174/x", "http://localhost:5173")).toBe(false);
    expect(isInsideApp("não é url", "app://tino/index.html")).toBe(false);
  });
});

describe("isOpenableExternally", () => {
  it("só https", () => {
    expect(isOpenableExternally("https://example.com/a")).toBe(true);
    expect(isOpenableExternally("http://example.com")).toBe(false);
    expect(isOpenableExternally("file:///C:/Windows/System32/calc.exe")).toBe(false);
    expect(isOpenableExternally("javascript:alert(1)")).toBe(false);
    expect(isOpenableExternally("ms-msdt:/id")).toBe(false);
  });
});
