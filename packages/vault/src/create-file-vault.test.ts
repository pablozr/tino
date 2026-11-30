import { readdir } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFileVault } from "./create-file-vault.ts";
import { createTempRoots, sampleCourse, sampleLesson, sampleSession } from "./testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

describe("createFileVault", () => {
  it("expõe o caminho da aula dentro da raiz e recusa ids que escapam", async () => {
    const root = resolve(await roots.make());
    const vault = createFileVault({ root });
    const path = vault.lessonFilePath({ courseId: "sistemas-distribuidos", lessonId: "03-filas" });
    expect(path).toBe(join(root, "cursos", "sistemas-distribuidos", "03-filas.md"));
    expect(() => vault.lessonFilePath({ courseId: "..", lessonId: "03-filas" })).toThrow();
    expect(() => vault.lessonFilePath({ courseId: "curso", lessonId: "../../x" })).toThrow();
  });

  it("nunca escreve fora da raiz, mesmo com ids e datas maliciosos", async () => {
    const parent = await roots.make();
    const root = join(parent, "dados");
    const vault = createFileVault({ root });
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "" });

    await expect(vault.writeCourse(sampleCourse({ id: "../fora" }))).rejects.toThrow();
    await expect(vault.writeLesson("../fora", sampleLesson())).rejects.toThrow();
    await expect(vault.writeLesson("curso", sampleLesson({ id: "../../fora" }))).rejects.toThrow();
    await expect(vault.writeToday(sampleSession("../../fora"))).rejects.toThrow();
    await expect(vault.appendConversation("../../fora", { at: "2026-11-30T10:00:00.000Z", role: "user", text: "x" })).rejects.toThrow();
    await expect(vault.readConversation("..\\..\\fora")).rejects.toThrow();

    expect(await readdir(parent)).toEqual(["dados"]);
    expect(await readdir(root)).toEqual(["perfil.md"]);
  });

  it("guarda hoje, arquiva e lista; progresso, perfil, plano e conversa fazem ida e volta pela porta", async () => {
    const root = await roots.make();
    const vault = createFileVault({ root });

    await vault.writeToday(sampleSession("2026-11-29"));
    await vault.archiveToday();
    await vault.writeToday(sampleSession("2026-11-30"));
    expect((await vault.listSessions("2026-11-01")).map((s) => s.date)).toEqual(["2026-11-29"]);
    expect((await vault.readToday())?.date).toBe("2026-11-30");

    const progress = { version: 1 as const, lessons: { "sistemas-distribuidos/03-filas": { completedAt: "2026-11-30T10:00:00.000Z" } } };
    await vault.writeProgress(progress);
    expect(await vault.readProgress()).toEqual(progress);

    await vault.writePlan({ dailyMinutes: 30, body: "" });
    expect(await vault.readPlan()).toEqual({ dailyMinutes: 30, body: "" });
    expect(await vault.readProfile()).toBeNull();

    await vault.writeCourse(sampleCourse());
    await vault.writeLesson("sistemas-distribuidos", sampleLesson());
    const { courses, issues } = await vault.listCourses();
    expect(issues).toEqual([]);
    expect(courses.map((c) => c.id)).toEqual(["sistemas-distribuidos"]);
    expect(vault.issues()).toEqual([]);
    expect(basename(dirname(vault.lessonFilePath({ courseId: "sistemas-distribuidos", lessonId: "03-filas" })))).toBe("sistemas-distribuidos");
  });
});
