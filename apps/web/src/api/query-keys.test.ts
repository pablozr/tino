import { describe, expect, it } from "vitest";
import { keysForTopics, queryKeys } from "./query-keys.ts";

describe("keysForTopics", () => {
  it("joins the keys of each topic without repeating any", () => {
    const keys = keysForTopics(["progress", "today"]);
    expect(keys).toHaveLength(new Set(keys.map((key) => JSON.stringify(key))).size);
    expect(keys).toEqual(
      expect.arrayContaining([queryKeys.overview, queryKeys.today, queryKeys.lesson, queryKeys.board, queryKeys.trail, queryKeys.evidence]),
    );
    expect(keys).toHaveLength(6);
  });

  it("invalidates the mistakes when assessments change", () => {
    expect(keysForTopics(["assessments"])).toContainEqual(queryKeys.mistakes);
  });

  it("invalidates the calibration when assessments change", () => {
    expect(keysForTopics(["assessments"])).toContainEqual(queryKeys.calibration);
  });

  it("opens the next step again when a course changes", () => {
    expect(keysForTopics(["courses"])).toContainEqual(queryKeys.today);
  });

  it("atualiza a prova das aulas quando algo de que ela depende muda", () => {
    for (const topic of ["assessments", "reviews", "progress", "courses"] as const) {
      expect(keysForTopics([topic])).toContainEqual(queryKeys.evidence);
    }
  });

  it("atualiza o rumo quando muda algo que ele mostra", () => {
    for (const topic of ["directions", "routine", "courses", "plan", "profile"] as const) {
      expect(keysForTopics([topic])).toContainEqual(queryKeys.directions);
    }
    expect(keysForTopics(["routine"])).toEqual(expect.arrayContaining([queryKeys.routine, queryKeys.today]));
  });

  it("reabre Agora quando a rotina muda: o dia livre e o resumo da semana vêm dela", () => {
    expect(keysForTopics(["routine"])).toContainEqual(queryKeys.today);
  });

  it("reabre Agora quando o rumo ou a conversa muda: o fechamento do teste e o pedido aberto vêm deles", () => {
    expect(keysForTopics(["directions"])).toContainEqual(queryKeys.today);
    expect(keysForTopics(["conversation"])).toContainEqual(queryKeys.today);
  });

  it("returns no keys for no topics", () => {
    expect(keysForTopics([])).toEqual([]);
  });
});
