import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { createManifestReader } from "./manifest.ts";
import { createTempRoots, sampleCourse, sampleLesson, sampleSession } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

describe("manifest", () => {
  it("lista os 7 tipos de arquivo, ordenados por caminho, com hash do conteúdo", async () => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeToday(sampleSession("2026-11-30"));
    await vault.writeProgress({ version: 1, lessons: {} });
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "Perfil." });
    await vault.writePlan({ dailyMinutes: 25, body: "Plano." });
    await vault.writeCourse(sampleCourse());
    await vault.writeLesson("sistemas-distribuidos", sampleLesson());
    await mkdir(join(root, "sessoes"));
    await writeFile(join(root, "sessoes", "2026-11-29.json"), JSON.stringify(sampleSession("2026-11-29")));

    const entries = await vault.manifest();
    expect(entries.map((e) => [e.path, e.kind])).toEqual([
      ["cursos/sistemas-distribuidos/03-filas.md", "lesson"],
      ["cursos/sistemas-distribuidos/COURSE.md", "course"],
      ["hoje.json", "today"],
      ["perfil.md", "profile"],
      ["plano.md", "plan"],
      ["progresso.json", "progress"],
      ["sessoes/2026-11-29.json", "session"],
    ]);
    const lesson = entries[0]!;
    expect(lesson).toMatchObject({ courseId: "sistemas-distribuidos", lessonId: "03-filas", date: null });
    expect(entries[6]).toMatchObject({ courseId: null, lessonId: null, date: "2026-11-29" });
    const profile = entries[3]!;
    expect(profile.sha256).toBe(createHash("sha256").update(await readFile(join(root, "perfil.md"))).digest("hex"));
    expect(profile.size).toBeGreaterThan(0);
  });

  it("muda o hash quando o conteúdo muda", async () => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "A" });
    const before = (await vault.manifest())[0]!;
    await vault.writeProfile({ updatedAt: "2026-11-30", body: "B" });
    const after = (await vault.manifest())[0]!;
    expect(after.path).toBe(before.path);
    expect(after.sha256).not.toBe(before.sha256);
  });

  it("ignora temporários, arquivos inválidos e nomes que não são ids", async () => {
    const root = await roots.make();
    await mkdir(join(root, "sessoes"));
    await mkdir(join(root, "cursos", "Curso Ruim"), { recursive: true });
    await mkdir(join(root, "cursos", "ok"), { recursive: true });
    await writeFile(join(root, "hoje.json"), "{}");
    await writeFile(join(root, "hoje.invalid-1.json"), "{}");
    await writeFile(join(root, ".tmp-x"), "x");
    await writeFile(join(root, "sessoes", ".tmp-2026-11-29.json"), "{}");
    await writeFile(join(root, "sessoes", "ontem.json"), "{}");
    await writeFile(join(root, "cursos", "Curso Ruim", "COURSE.md"), "x");
    await writeFile(join(root, "cursos", "ok", ".tmp-01-a.md"), "x");
    await writeFile(join(root, "cursos", "ok", "notas.md"), "x");

    expect((await createManifestReader(root).manifest()).map((e) => e.path)).toEqual(["hoje.json"]);
  });

  it("devolve lista vazia para uma pasta vazia", async () => {
    const root = await roots.make();
    expect(await createManifestReader(root).manifest()).toEqual([]);
  });
});
