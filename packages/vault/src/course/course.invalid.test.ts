import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { topicForPath } from "../fs/paths.ts";
import { vaultTest, sampleCourse, sampleLesson } from "../testing/vault.test-data.ts";

const COURSE = "sistemas-distribuidos";

describe("aula e curso ilegíveis", () => {
  vaultTest("guarda cópia antes de gravar por cima e mantém o aviso até a cópia sair", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeCourse(sampleCourse());
    await vault.writeLesson(COURSE, sampleLesson());
    const dir = join(root, "cursos", COURSE);
    const edited = { lesson: "---\nminutes: dez\n---\nMINHA ANOTACAO\n", course: "anotação sem cabeçalho\n" };
    await writeFile(join(dir, "03-filas.md"), edited.lesson);
    await writeFile(join(dir, "COURSE.md"), edited.course);

    await vault.writeLesson(COURSE, sampleLesson());
    await vault.writeCourse(sampleCourse());

    const names = await readdir(dir);
    const lessonCopy = names.find((n) => n.startsWith("03-filas.invalid-") && n.endsWith(".md")) ?? "";
    const courseCopy = names.find((n) => n.startsWith("COURSE.invalid-") && n.endsWith(".md")) ?? "";
    expect(await readFile(join(dir, lessonCopy), "utf8")).toBe(edited.lesson);
    expect(await readFile(join(dir, courseCopy), "utf8")).toBe(edited.course);

    const { courses, issues } = await vault.listCourses();
    expect(issues).toEqual([]);
    expect(courses[0]?.lessons.map((l) => l.id)).toEqual(["03-filas"]);
    expect((await vault.manifest()).map((e) => e.path)).toEqual([`cursos/${COURSE}/03-filas.md`, `cursos/${COURSE}/COURSE.md`]);
    expect(topicForPath(`cursos/${COURSE}/${lessonCopy}`)).toBeNull();

    const reopened = createFileVault({ root }).issues();
    expect(reopened).toEqual(vault.issues());
    expect(reopened.map((i) => i.path).sort()).toEqual([`cursos/${COURSE}/03-filas.md`, `cursos/${COURSE}/COURSE.md`]);
    expect(reopened.find((i) => i.path.endsWith("03-filas.md"))?.message).toContain(lessonCopy);

    await rm(join(dir, lessonCopy));
    await rm(join(dir, courseCopy));
    expect(vault.issues()).toEqual([]);
  });

  vaultTest("gravar por cima de arquivo válido não cria cópia", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    for (let i = 0; i < 2; i++) {
      await vault.writeCourse(sampleCourse());
      await vault.writeLesson(COURSE, sampleLesson());
    }
    expect((await readdir(join(root, "cursos", COURSE))).sort()).toEqual(["03-filas.md", "COURSE.md"]);
  });

  vaultTest("perfil e plano ilegíveis também ganham cópia antes da gravação", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await writeFile(join(root, "perfil.md"), "meu perfil escrito à mão\n");
    await writeFile(join(root, "plano.md"), "meu plano escrito à mão\n");

    await vault.writeProfile({ updatedAt: "2026-11-30", repos: [], body: "Perfil novo." });
    await vault.writePlan({ currentCourse: COURSE, dailyMinutes: 25, startedOn: "2026-11-30", weeks: 4, body: "Plano novo." });

    const names = await readdir(root);
    const copyOf = (name: string) => readFile(join(root, names.find((n) => n.startsWith(`${name}.invalid-`)) ?? ""), "utf8");
    expect(await copyOf("perfil")).toBe("meu perfil escrito à mão\n");
    expect(await copyOf("plano")).toBe("meu plano escrito à mão\n");
    expect(vault.issues().map((i) => i.path).sort()).toEqual(["perfil.md", "plano.md"]);
  });
});
