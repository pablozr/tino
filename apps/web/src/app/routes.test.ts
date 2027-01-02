import { describe, expect, it } from "vitest";
import { parseRoute, routeHref } from "./routes.ts";

describe("parseRoute", () => {
  it("cai na Conversa quando o hash está vazio ou é desconhecido", () => {
    expect(parseRoute("")).toEqual({ screen: "today" });
    expect(parseRoute("#/nada")).toEqual({ screen: "today" });
    expect(parseRoute("#/hoje")).toEqual({ screen: "today" });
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

  it("#/revisao pode trazer só alguns cartões", () => {
    const route = { screen: "review" as const, cards: [{ lessonRef: { courseId: "sd", lessonId: "02-filas" }, cardId: "c 1/&a" }, { lessonRef: { courseId: "sd", lessonId: "03-cache" }, cardId: "c1" }] };
    expect(parseRoute(routeHref(route))).toEqual(route);
    expect(parseRoute("#/revisao?cartao=sd")).toEqual({ screen: "review" });
  });

  it("#/revisao sem aula é a revisão misturada", () => {
    expect(parseRoute("#/revisao")).toEqual({ screen: "review" });
    expect(routeHref({ screen: "review" })).toBe("#/revisao");
  });

  it("lê a revisão e volta ao mesmo hash", () => {
    const route = { screen: "review", courseId: "sd", lessonId: "02-filas" } as const;
    expect(parseRoute("#/revisao/sd/02-filas")).toEqual(route);
    expect(routeHref(route)).toBe("#/revisao/sd/02-filas");
  });

  it("lê os parâmetros do orientador", () => {
    expect(parseRoute("#/orientador?ask=guardado&draft=oi%20tudo")).toEqual({
      screen: "tutor",
      ask: "guardado",
      draft: "oi tudo",
    });
    expect(parseRoute("#/orientador")).toEqual({ screen: "tutor" });
  });

  it("lê o guardado em foco e ignora id inválido", () => {
    expect(parseRoute("#/orientador?ask=guardado&saved=2026-11-16-ownership")).toEqual({
      screen: "tutor",
      ask: "guardado",
      saved: "2026-11-16-ownership",
    });
    expect(parseRoute("#/orientador?saved=../x")).toEqual({ screen: "tutor" });
    expect(routeHref({ screen: "tutor", ask: "guardado", saved: "2026-11-16-ownership" })).toBe(
      "#/orientador?ask=guardado&saved=2026-11-16-ownership",
    );
  });

  it("lê o estudo e a aula em foco, e ignora o que é inválido", () => {
    expect(parseRoute("#/estudo/sd")).toEqual({ screen: "study", courseId: "sd" });
    expect(parseRoute("#/estudo/sd?lesson=02-filas")).toEqual({ screen: "study", courseId: "sd", lesson: "02-filas" });
    expect(parseRoute("#/estudo/sd?lesson=../x")).toEqual({ screen: "study", courseId: "sd" });
    expect(parseRoute("#/estudo/..%2Fx")).toEqual({ screen: "today" });
    expect(routeHref({ screen: "study", courseId: "sd" })).toBe("#/estudo/sd");
    expect(routeHref({ screen: "study", courseId: "sd", lesson: "02-filas" })).toBe("#/estudo/sd?lesson=02-filas");
  });

  it("o link antigo da trilha leva ao estudo", () => {
    expect(parseRoute("#/trilha/sd")).toEqual({ screen: "study", courseId: "sd" });
    expect(parseRoute("#/trilha/..%2Fx")).toEqual({ screen: "today" });
  });

  it("lê as configurações", () => {
    expect(parseRoute("#/configuracoes")).toEqual({ screen: "settings" });
    expect(routeHref({ screen: "settings" })).toBe("#/configuracoes");
  });

  it("lê o provedor que as configurações destacam e ignora um desconhecido (card 235)", () => {
    expect(parseRoute("#/configuracoes?provedor=codex")).toEqual({ screen: "settings", provider: "codex" });
    expect(parseRoute("#/configuracoes?provedor=claude")).toEqual({ screen: "settings", provider: "claude" });
    expect(parseRoute("#/configuracoes?provedor=outro")).toEqual({ screen: "settings" });
    expect(routeHref({ screen: "settings", provider: "codex" })).toBe("#/configuracoes?provedor=codex");
  });

  it("lê o rumo, e os endereços antigos dos guardados levam a ele", () => {
    for (const hash of ["#/rumo", "#/quadro", "#/guardados"]) expect(parseRoute(hash)).toEqual({ screen: "direction" });
  });
});

describe("routeHref", () => {
  it("devolve o hash de cada tela", () => {
    expect(routeHref({ screen: "today" })).toBe("#/hoje");
    expect(routeHref({ screen: "direction" })).toBe("#/rumo");
    expect(routeHref({ screen: "lesson", courseId: "sd", lessonId: "02-filas", from: "today" })).toBe("#/aula/sd/02-filas?from=today");
    expect(routeHref({ screen: "tutor", ask: "guardado" })).toBe("#/orientador?ask=guardado");
    expect(routeHref({ screen: "tutor" })).toBe("#/orientador");
  });

  it("volta ao mesmo destino ao ler o que escreveu", () => {
    for (const hash of ["#/hoje", "#/rumo", "#/configuracoes", "#/configuracoes?provedor=codex", "#/aula/sd/02-filas?from=today", "#/orientador?ask=guardado", "#/estudo/sd", "#/estudo/sd?lesson=02-filas"]) {
      expect(routeHref(parseRoute(hash))).toBe(hash);
    }
  });
});
