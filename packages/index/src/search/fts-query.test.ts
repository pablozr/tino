import { describe, expect, it } from "vitest";
import { toFtsQuery } from "./fts-query.ts";

describe("toFtsQuery", () => {
  it("põe cada token entre aspas e o último com prefixo", () => {
    expect(toFtsQuery("filas idempotência")).toBe('"filas" "idempotência"*');
  });

  it("descarta pontuação, aspas e parênteses", () => {
    expect(toFtsQuery('"filas" (AND) -x: y*')).toBe('"filas" "AND"*');
  });

  it("ignora tokens de um caractere e limita a 8 tokens", () => {
    expect(toFtsQuery("a b")).toBeNull();
    expect(toFtsQuery("aa bb cc dd ee ff gg hh ii jj")).toBe('"aa" "bb" "cc" "dd" "ee" "ff" "gg" "hh"*');
  });

  it("devolve null sem tokens", () => {
    expect(toFtsQuery("  ()-- ")).toBeNull();
  });
});
