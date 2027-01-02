import { cp } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { assessmentId, calibrationResponseSchema, mistakesResponseSchema, overviewResponseSchema } from "@tino/core";
import type { Assessment } from "@tino/core";
import { DEFAULT_LIMITS } from "@tino/agent";
import type { ToolContext } from "@tino/agent";
import { createSqliteIndex } from "@tino/index";
import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { readStateTool } from "../../../agent/src/tools/read-state.tool.ts";
import { calibrationRoutes } from "../routes/calibration.routes.ts";
import { mistakesRoutes } from "../routes/mistakes.routes.ts";
import { overviewRoutes } from "../routes/overview.routes.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { buildTodayView } from "../usecases/today-view.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12);
const noon = (day: number, minute = 0) => new Date(2026, 10, day, 12, minute).toISOString();

const graded = (courseId: string, day: number, minute: number, score: number): Assessment => {
  const item = { target: "exercise" as const, courseId, lessonId: "01-primeira" };
  const answeredAt = noon(day, minute);
  return {
    id: assessmentId(item, answeredAt), item, answer: { text: "Uma.", confidence: "certeza" }, answeredAt, elapsedMs: null,
    status: "corrigida", score, option: null, criteria: [], gradedBy: { by: "core" }, gradedAt: answeredAt,
    ...(score < 50 ? { mistake: { id: "troca-as-duas", label: "Troca uma pela outra", source: "opcao" as const } } : {}),
  };
};

describe("o tutor e a tela dizem os mesmos números", () => {
  it("aulas, dias com estudo, certeza e erros, com um estudo arquivado no cofre", async () => {
    const { vault, root } = await vaults.make();
    await cp(join(root, "cursos", "exemplo"), join(root, "cursos", "velho"), { recursive: true });
    await vault.writeStudies({ version: 1, archived: ["velho"] });
    // A fixture já tem exemplo/01-primeira, de 02/11. As outras: uma sumida do roteiro e uma do estudo arquivado.
    const progress = await vault.readProgress();
    await vault.writeProgress({ ...progress, lessons: { ...progress.lessons, "exemplo/09-removida": { completedAt: noon(28) }, "velho/01-primeira": { completedAt: noon(26) } } });
    for (const a of [graded("exemplo", 24, 0, 10), graded("exemplo", 24, 1, 10), graded("exemplo", 24, 2, 90), graded("velho", 22, 0, 10), graded("velho", 22, 1, 10)]) {
      await vault.saveAssessment(a);
    }

    const index = createSqliteIndex({ file: ":memory:", vaultRoot: root, source: vault });
    const app = express()
      .use(calibrationRoutes({ vault, now }))
      .use(mistakesRoutes({ vault, index, now }))
      .use(overviewRoutes({ vault, now, tutor: { status: () => ({ state: "ready" }) } as never }));
    const server = app.listen(0, "127.0.0.1");
    try {
      await new Promise((resolve) => server.once("listening", resolve));
      const get = async (path: string) => (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`)).json();
      const ctx = { vault, index, now, limits: DEFAULT_LIMITS, counters: new Map(), onCall: () => {}, emit: () => {}, signal: new AbortController().signal } as unknown as ToolContext;
      const tool = async (courseId?: string) => (await readStateTool.call(courseId ? { courseId } : {}, ctx)).text;

      const general = await tool();
      const today = await buildTodayView({ vault, index, now });
      const { courses } = overviewResponseSchema.pick({ courses: true }).parse(await get("/api/overview"));
      const done = (archived: boolean) => courses.filter((c) => c.archived === archived).reduce((sum, c) => sum + c.done, 0);

      expect(done(false)).toBe(1);
      expect(general).toContain(`aulas concluídas: ${done(false)} (`);
      expect(general).toContain(`fora deste total, ${done(true)} em estudos arquivados`);
      expect(general).toContain(`curso atual: ${today.andamento.course!.title}, ${today.andamento.course!.done}/${today.andamento.course!.total} aulas`);
      // 22 e 24 por respostas; 26 e 28 só por aula concluída.
      expect(today.andamento.sessions14).toBe(4);
      expect(general).toContain(`dias com estudo nos últimos 14: ${today.andamento.sessions14} (`);

      // Sem curso pedido, o tutor soma o que as telas dos estudos não arquivados mostram.
      for (const [courseId, text] of [["exemplo", general], ["exemplo", await tool("exemplo")], ["velho", await tool("velho")]] as const) {
        const calibration = calibrationResponseSchema.parse(await get(`/api/courses/${courseId}/calibration`));
        const sure = calibration.levels.find((l) => l.confidence === "certeza")!;
        expect(text).toContain(`- Tenho certeza: acertou ${sure.right} de ${sure.graded}`);
        const [mistake] = mistakesResponseSchema.parse(await get(`/api/courses/${courseId}/mistakes`)).mistakes;
        expect(text).toContain(`(id ${mistake!.id}): ${mistake!.count} vezes; aulas ${courseId}/01-primeira\n`);
      }
    } finally {
      server.close();
      index.close();
    }
  });
});
