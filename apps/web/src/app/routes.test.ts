import { describe, expect, it } from "vitest";
import { parseRoute, routeHref } from "./routes.ts";

describe("parseRoute", () => {
  it("cai em Hoje quando o hash está vazio ou é desconhecido", () => {
    expect(parseRoute("")).toEqual({ screen: "today" });
    expect(parseRoute("#/nada")).toEqual({ screen: "today" });
  });

  it("lê a aula e a origem", () => {
    expect(parseRoute("#/aula/sd/02-filas?from=today")).toEqual({
      screen: "lesson",
      courseId: "sd",
      lessonId: "02-filas",
      from: "today",
    });
    expect(parseRoute("#/aula/sd/02-filas")).toEqual({ screen: "lesson", courseId: "sd", lessonId: "02-filas" });
  });

  it("lê a revisão e volta ao mesmo hash", () => {
    const route = { screen: "review", courseId: "sd", lessonId: "02-filas" } as const;
    expect(parseRoute("#/revisao/sd/02-filas")).toEqual(route);
    expect(routeHref(route)).toBe("#/revisao/sd/02-filas");
  });

  it("lê os parâmetros do orientador", () => {
    expect(parseRoute("#/orientador?ask=ordem&lesson=sd/02-filas&draft=oi%20tudo")).toEqual({
      screen: "tutor",
      ask: "ordem",
      lesson: "sd/02-filas",
      draft: "oi tudo",
    });
    expect(parseRoute("#/orientador")).toEqual({ screen: "tutor" });
  });

  it("lê o quadro", () => {
    expect(parseRoute("#/quadro")).toEqual({ screen: "board" });
  });
});

describe("routeHref", () => {
  it("devolve o hash de cada tela", () => {
    expect(routeHref({ screen: "today" })).toBe("#/hoje");
    expect(routeHref({ screen: "board" })).toBe("#/quadro");
    expect(routeHref({ screen: "lesson", courseId: "sd", lessonId: "02-filas", from: "today" })).toBe("#/aula/sd/02-filas?from=today");
    expect(routeHref({ screen: "tutor", ask: "ordem" })).toBe("#/orientador?ask=ordem");
    expect(routeHref({ screen: "tutor" })).toBe("#/orientador");
  });

  it("volta ao mesmo destino ao ler o que escreveu", () => {
    for (const hash of ["#/hoje", "#/quadro", "#/aula/sd/02-filas?from=today", "#/orientador?lesson=sd%2F02-filas"]) {
      expect(routeHref(parseRoute(hash))).toBe(hash);
    }
  });
});
