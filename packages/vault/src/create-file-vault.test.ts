import { link, mkdir, readdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, parse, resolve } from "node:path";
import { describe, expect } from "vitest";
import { createFileVault } from "./create-file-vault.ts";
import { vaultTest, sampleCourse, sampleLesson, sampleSession } from "./testing/vault.test-data.ts";

describe("createFileVault", () => {
  vaultTest("expõe o caminho da aula dentro da raiz e recusa ids que escapam", async (roots) => {
    const root = resolve(await roots.make());
    const vault = createFileVault({ root });
    const path = vault.lessonFilePath({ courseId: "sistemas-distribuidos", lessonId: "03-filas" });
    expect(path).toBe(join(await realpath(root), "cursos", "sistemas-distribuidos", "03-filas.md"));
    expect(() => vault.lessonFilePath({ courseId: "..", lessonId: "03-filas" })).toThrow();
    expect(() => vault.lessonFilePath({ courseId: "curso", lessonId: "../../x" })).toThrow();
  });

  vaultTest("nunca escreve fora da raiz, mesmo com ids e datas maliciosos", async (roots) => {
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
    await expect(vault.readCourse(parent)).resolves.toMatchObject({ ok: false, error: { message: expect.stringContaining("id de curso inválido") } });
    await expect(vault.writeLesson(parent, sampleLesson())).rejects.toThrow("id de curso inválido");

    expect(await readdir(parent)).toEqual(["dados"]);
    expect(await readdir(root)).toEqual(["perfil.md"]);
  });

  vaultTest("valida a raiz antes de montar o cofre, sem criar arquivos", async (roots) => {
    const parent = await roots.make();
    const regularFile = join(parent, "arquivo");
    await writeFile(regularFile, "fictício");

    expect(() => createFileVault({ root: "" })).toThrow("Raiz do cofre inválida");
    expect(() => createFileVault({ root: parse(parent).root })).toThrow("Raiz do cofre inválida");
    expect(() => createFileVault({ root: regularFile })).toThrow("caminho recusado");
  });

  vaultTest("abre pelo caminho real quando há uma junção acima da raiz", async (roots) => {
    const parent = await roots.make();
    const target = await roots.make();
    const alias = join(parent, "atalho");
    const root = join(target, "dados");
    await symlink(target, alias, process.platform === "win32" ? "junction" : "dir");

    const vault = createFileVault({ root: join(alias, "dados") });
    await vault.writeCourse(sampleCourse());
    const reopened = createFileVault({ root: join(alias, "dados") });
    expect((await reopened.listCourses()).courses.map(({ id }) => id)).toEqual(["sistemas-distribuidos"]);
    expect(reopened.lessonFilePath({ courseId: "sistemas-distribuidos", lessonId: "03-filas" }))
      .toBe(join(await realpath(root), "cursos", "sistemas-distribuidos", "03-filas.md"));
  });

  vaultTest("recusa diretório vinculado na leitura, no manifesto e na escrita", async (roots) => {
    const root = await roots.make();
    const outside = await roots.make();
    const externalVault = createFileVault({ root: outside });
    const course = sampleCourse();
    const lesson = sampleLesson();
    await externalVault.writeCourse(course);
    await externalVault.writeLesson(course.id, lesson);
    const externalCourse = join(outside, "cursos", course.id);
    await mkdir(join(root, "cursos"));
    await symlink(externalCourse, join(root, "cursos", course.id), process.platform === "win32" ? "junction" : "dir");
    const warnings: string[] = [];
    const vault = createFileVault({ root, log: (message) => warnings.push(message) });
    const valid = sampleCourse({ id: "curso-valido" });
    await vault.writeCourse(valid);
    const ref = { courseId: course.id, lessonId: lesson.id };

    expect(await vault.readLesson(ref)).toMatchObject({ ok: false, error: { message: expect.stringContaining("Link simbólico ou junção") } });
    expect((await vault.listCourses()).courses.map(({ id }) => id)).toEqual([valid.id]);
    expect((await vault.manifest()).map(({ path }) => path)).toEqual([`cursos/${valid.id}/COURSE.md`]);
    expect(warnings).toContain(`Link simbólico ou junção recusado no cofre: "cursos/${course.id}".`);
    expect(() => vault.lessonFilePath(ref)).toThrow("Link simbólico ou junção");
    await expect(vault.writeCourse({ ...course, title: "Curso alterado" })).rejects.toThrow("Link simbólico ou junção");
    await expect(vault.writeLesson(course.id, sampleLesson({ id: "04-outbox" }))).rejects.toThrow("Link simbólico ou junção");
    expect(await externalVault.readCourse(course.id)).toEqual({ ok: true, value: course });
    expect(await readdir(externalCourse)).toEqual(["03-filas.md", "COURSE.md"]);
  });

  vaultTest("recusa redirecionamento de sessões e conversas sem escrever no destino", async (roots) => {
    const root = await roots.make();
    const outside = await roots.make();
    const warnings: string[] = [];
    const vault = createFileVault({ root, log: (message) => warnings.push(message) });
    const session = sampleSession();
    await vault.writeToday(session);
    const kind = process.platform === "win32" ? "junction" : "dir";
    await symlink(outside, join(root, "sessoes"), kind);
    await symlink(outside, join(root, "conversas"), kind);

    expect(await vault.listSessions(session.date)).toEqual([]);
    expect(warnings).toContain('Link simbólico ou junção recusado no cofre: "sessoes".');
    await expect(vault.archiveToday()).rejects.toThrow("Link simbólico ou junção");
    await expect(vault.appendConversation(session.date, { at: `${session.date}T10:00:00.000Z`, role: "user", text: "Teste" })).rejects.toThrow("Link simbólico ou junção");
    expect(await vault.readToday()).toEqual(session);
    expect(await readdir(outside)).toEqual([]);
  });

  vaultTest("recusa arquivo com outro vínculo antes de ler, indexar ou gravar", async (roots) => {
    const root = await roots.make();
    const outside = await roots.make();
    const file = join(outside, "ficticio.md");
    await writeFile(file, "Exemplo externo");
    await link(file, join(root, "perfil.md"));
    const warnings: string[] = [];
    const vault = createFileVault({ root, log: (message) => warnings.push(message) });

    await expect(vault.readProfile()).rejects.toThrow("caminho recusado");
    expect(await vault.manifest()).toEqual([]);
    expect(warnings).toContain('Tipo de caminho recusado no cofre: "perfil.md".');
    await expect(vault.writeProfile({ updatedAt: "2026-11-30", body: "Exemplo novo" })).rejects.toThrow("caminho recusado");
    expect(await readFile(file, "utf8")).toBe("Exemplo externo");
  });

  vaultTest("recusa links simbólicos de arquivo quando o sistema permite criá-los", async (roots, context) => {
    const root = await roots.make();
    const outside = await roots.make();
    const file = join(outside, "ficticio.md");
    await writeFile(file, "Exemplo externo");
    try {
      await symlink(file, join(root, "perfil.md"), "file");
    } catch (error) {
      if (process.platform === "win32" && (error as NodeJS.ErrnoException).code === "EPERM") {
        context.skip("Windows exige permissão para criar links simbólicos de arquivo.");
      }
      throw error;
    }
    const warnings: string[] = [];
    const vault = createFileVault({ root, log: (message) => warnings.push(message) });

    await expect(vault.readProfile()).rejects.toThrow("Link simbólico ou junção");
    expect(await vault.manifest()).toEqual([]);
    expect(warnings).toContain('Link simbólico ou junção recusado no cofre: "perfil.md".');
    await expect(vault.writeProfile({ updatedAt: "2026-11-30", body: "Exemplo novo" })).rejects.toThrow("Link simbólico ou junção");
    expect(await readFile(file, "utf8")).toBe("Exemplo externo");
  });

  vaultTest("guarda hoje, arquiva e lista; progresso, perfil, plano e conversa fazem ida e volta pela porta", async (roots) => {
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
