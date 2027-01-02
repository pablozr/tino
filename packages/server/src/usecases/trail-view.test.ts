import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Assessment } from "@tino/core";
import { createTempVaults } from "../testing/temp-vault.ts";
import { buildTrailView } from "./trail-view.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = new Date(2026, 10, 30, 12, 0, 0);

function graded(id: string, courseId: string, lessonId: string, score: number): Assessment {
  return {
    id,
    item: { target: "exercise", courseId, lessonId },
    answer: { text: "" },
    answeredAt: "2026-11-30T12:00:00.000Z",
    elapsedMs: null,
    status: "corrigida",
    score,
    option: null,
    criteria: [],
    gradedBy: { by: "core" },
    gradedAt: "2026-11-30T12:00:00.000Z",
  };
}

describe("buildTrailView", () => {
  it("devolve null quando o curso não existe", async () => {
    const { vault } = await vaults.make();
    expect(await buildTrailView(vault, "nada", now)).toBeNull();
  });

  it("deixa a aula concluída sem nota em andamento e libera a seguinte", async () => {
    const { vault } = await vaults.make();
    const trail = (await buildTrailView(vault, "exemplo", now))!;
    expect(trail.mapped).toBe("none");
    expect(trail.units.map((u) => u.nodes[0]?.state)).toEqual(["andamento", "liberado", "liberado"]);
    expect(trail.next).toEqual({ lessonId: "02-segunda", nodeId: "02-segunda" });
  });

  it("marca o conceito como firme pelas notas da aula", async () => {
    const { vault } = await vaults.make();
    await vault.saveAssessment(graded("a1", "exemplo", "01-primeira", 90));
    await vault.saveAssessment(graded("a2", "exemplo", "01-primeira", 100));
    const trail = (await buildTrailView(vault, "exemplo", now))!;
    expect(trail.units[0]?.nodes).toMatchObject([{ id: "exemplo", state: "firme" }]);
  });

  it("diz qual pré-requisito do plano ficou sem ligação quando a aula escrita usa outros conceitos", async () => {
    const { vault } = await vaults.make();
    const course = await vault.readCourse("exemplo");
    if (!course.ok) throw new Error("fixture sem curso");
    // A aula escrita 01 traz o conceito "exemplo", não o "base" do plano; "exemplo-2" tem nome parecido e não pode ser ligado.
    const planned: Record<string, { id: string; label: string; requires?: string[] }[]> = {
      "01-primeira": [{ id: "base", label: "Base" }],
      "03-terceira": [{ id: "exemplo-2", label: "Exemplo 2", requires: ["base"] }],
    };
    await vault.writeCourse({ ...course.value, outline: course.value.outline.map((item) => ({ ...item, ...(planned[item.id] && { concepts: planned[item.id] }) })) });

    const trail = (await buildTrailView(vault, "exemplo", now))!;

    expect(trail.units[2]?.nodes).toMatchObject([{ id: "exemplo-2", requires: [] }]);
    expect(trail.units[2]?.unlinked).toEqual([{ concept: "Base", lessonId: "01-primeira", title: course.value.outline[0]!.title }]);
    expect(trail.units[0]?.unlinked).toBeUndefined();
  });

  it("conta a nota de um conceito dada em outro curso", async () => {
    const { vault, root } = await vaults.make();
    const lesson = (await readFile(join(root, "cursos", "exemplo", "01-primeira.md"), "utf8")).replace("- exemplo", "- base-comum");
    await mkdir(join(root, "cursos", "outro"), { recursive: true });
    await writeFile(join(root, "cursos", "outro", "01-primeira.md"), lesson);
    await cp(join(root, "cursos", "exemplo", "COURSE.md"), join(root, "cursos", "outro", "COURSE.md"));
    const course = await vault.readCourse("exemplo");
    if (!course.ok) throw new Error("fixture sem curso");
    await vault.writeCourse({
      ...course.value,
      outline: course.value.outline.map((item) => (item.id === "03-terceira" ? { ...item, concepts: [{ id: "base-comum", label: "Base comum" }] } : item)),
    });
    await vault.saveAssessment(graded("o1", "outro", "01-primeira", 95));
    await vault.saveAssessment(graded("o2", "outro", "01-primeira", 95));
    const trail = (await buildTrailView(vault, "exemplo", now))!;
    expect(trail.units[2]?.nodes).toMatchObject([{ id: "base-comum", state: "firme" }]);
  });
});
