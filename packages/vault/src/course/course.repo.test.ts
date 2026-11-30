import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createCourseRepo } from "./course.repo.ts";
import { createIssueBook } from "../fs/issue-book.ts";
import { createTempRoots, sampleCourse, sampleLesson } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

async function setup() {
  const root = await roots.make();
  const book = createIssueBook();
  return { root, book, repo: createCourseRepo(root, book) };
}

describe("course.repo", () => {
  it("ida e volta de curso e aula", async () => {
    const { repo } = await setup();
    await repo.writeCourse(sampleCourse());
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());

    const course = await repo.readCourse("sistemas-distribuidos");
    expect(course).toEqual({ ok: true, value: sampleCourse() });
    const lesson = await repo.readLesson({ courseId: "sistemas-distribuidos", lessonId: "03-filas" });
    expect(lesson).toEqual({ ok: true, value: sampleLesson() });
  });

  it("devolve erro para curso e aula inexistentes ou com id inválido", async () => {
    const { repo } = await setup();
    expect((await repo.readCourse("nada")).ok).toBe(false);
    expect((await repo.readLesson({ courseId: "nada", lessonId: "01-a" })).ok).toBe(false);
    expect((await repo.readCourse("../fora")).ok).toBe(false);
    expect((await repo.readLesson({ courseId: "curso", lessonId: "../../x" })).ok).toBe(false);
  });

  it("não escreve fora da raiz com ids maliciosos", async () => {
    const { root, repo } = await setup();
    await expect(repo.writeCourse(sampleCourse({ id: "../fora" }))).rejects.toThrow();
    await expect(repo.writeLesson("../fora", sampleLesson())).rejects.toThrow();
    await expect(repo.writeLesson("curso", sampleLesson({ id: "../../x" }))).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
  });

  it("lista cursos na ordem do outline, com aulas fora dele no fim e planejadas", async () => {
    const { repo } = await setup();
    await repo.writeCourse(sampleCourse({ outline: [{ id: "03-filas", title: "Filas" }, { id: "05-futura", title: "Futura" }] }));
    await repo.writeLesson("sistemas-distribuidos", sampleLesson({ id: "03b-outbox" }));
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());

    const { courses, issues } = await repo.listCourses();
    expect(issues).toEqual([]);
    expect(courses).toHaveLength(1);
    expect(courses[0]?.lessons.map((l) => l.id)).toEqual(["03-filas", "03b-outbox"]);
    expect(courses[0]?.planned.map((p) => p.id)).toEqual(["05-futura"]);
    expect(courses[0]?.total).toBe(3);
  });

  it("aula inválida aparece em issues e o arquivo continua intacto", async () => {
    const { root, book, repo } = await setup();
    await repo.writeCourse(sampleCourse());
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());
    const broken = join(root, "cursos", "sistemas-distribuidos", "04-outbox.md");
    await writeFile(broken, "sem frontmatter nenhum");

    const { courses, issues } = await repo.listCourses();
    expect(courses[0]?.lessons.map((l) => l.id)).toEqual(["03-filas"]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toBe("cursos/sistemas-distribuidos/04-outbox.md");
    expect(book.list()).toEqual(issues);
    expect(await readFile(broken, "utf8")).toBe("sem frontmatter nenhum");
  });

  it("curso sem COURSE.md, com COURSE.md inválido ou com nome inválido vira issue", async () => {
    const { root, repo } = await setup();
    await mkdir(join(root, "cursos", "vazio"), { recursive: true });
    await mkdir(join(root, "cursos", "quebrado"), { recursive: true });
    await writeFile(join(root, "cursos", "quebrado", "COURSE.md"), "---\ntitle: x\n---\n");
    await mkdir(join(root, "cursos", "Nome Ruim"), { recursive: true });

    const { courses, issues } = await repo.listCourses();
    expect(courses).toEqual([]);
    expect(issues.map((i) => i.path).sort()).toEqual(["cursos/Nome Ruim", "cursos/quebrado/COURSE.md", "cursos/vazio/COURSE.md"]);
  });

  it("arquivo de aula com nome inválido vira issue", async () => {
    const { root, repo } = await setup();
    await repo.writeCourse(sampleCourse());
    await writeFile(join(root, "cursos", "sistemas-distribuidos", "Anotacoes.md"), "texto");
    const { issues } = await repo.listCourses();
    expect(issues.map((i) => i.path)).toEqual(["cursos/sistemas-distribuidos/Anotacoes.md"]);
  });

  it("a issue some quando o arquivo volta a ser válido", async () => {
    const { root, book, repo } = await setup();
    await repo.writeCourse(sampleCourse());
    await writeFile(join(root, "cursos", "sistemas-distribuidos", "03-filas.md"), "quebrado");
    await repo.listCourses();
    expect(book.list()).toHaveLength(1);
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());
    expect(book.list()).toEqual([]);
  });

  it("uma listagem em andamento não regrava issue de aula que acabou de ser corrigida", async () => {
    const { root, book, repo } = await setup();
    await repo.writeCourse(sampleCourse());
    await writeFile(join(root, "cursos", "sistemas-distribuidos", "03-filas.md"), "quebrado");

    const listing = repo.listCourses();
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());
    await listing;

    expect(book.list()).toEqual([]);
  });
});
