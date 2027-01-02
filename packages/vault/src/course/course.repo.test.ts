import { mkdir, readdir, readFile, rename, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, vi } from "vitest";
import { createCourseRepo } from "./course.repo.ts";
import { createIssueBook } from "../fs/issue-book.ts";
import { vaultTest, sampleCourse, sampleLesson } from "../testing/vault.test-data.ts";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, readFile: vi.fn(actual.readFile), rename: vi.fn(actual.rename) };
});

const LONG_AGO = new Date(Date.now() - 60_000);

async function setup(makeRoot: () => Promise<string>) {
  const root = await makeRoot();
  const book = createIssueBook();
  return { root, book, repo: createCourseRepo(root, book) };
}

describe("course.repo", () => {
  vaultTest("listar no meio da primeira gravação do curso não acusa arquivo ilegível", async (roots) => {
    const { repo, book } = await setup(roots.make);
    const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    let during: Awaited<ReturnType<typeof repo.listCourses>> | undefined;
    vi.mocked(rename).mockImplementationOnce(async (from, to) => {
      during = await repo.listCourses();
      await actual.rename(from, to);
    });

    await repo.writeCourse(sampleCourse());

    expect(during).toEqual({ courses: [], issues: [] });
    expect(book.list()).toEqual([]);
    expect((await repo.listCourses()).courses).toHaveLength(1);
  });

  vaultTest("pasta de curso sem COURSE.md continua avisando", async (roots) => {
    const { root, repo, book } = await setup(roots.make);
    await mkdir(join(root, "cursos", "sem-arquivo"), { recursive: true });

    expect((await repo.listCourses()).issues.map((i) => i.path)).toEqual(["cursos/sem-arquivo/COURSE.md"]);
    expect(book.list()).toHaveLength(1);
  });

  vaultTest("ida e volta de curso e aula", async (roots) => {
    const { repo } = await setup(roots.make);
    await repo.writeCourse(sampleCourse());
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());

    const course = await repo.readCourse("sistemas-distribuidos");
    expect(course).toEqual({ ok: true, value: sampleCourse() });
    const lesson = await repo.readLesson({ courseId: "sistemas-distribuidos", lessonId: "03-filas" });
    expect(lesson).toEqual({ ok: true, value: sampleLesson() });
  });

  vaultTest("devolve erro para curso e aula inexistentes ou com id inválido", async (roots) => {
    const { repo } = await setup(roots.make);
    expect((await repo.readCourse("nada")).ok).toBe(false);
    expect((await repo.readLesson({ courseId: "nada", lessonId: "01-a" })).ok).toBe(false);
    expect((await repo.readCourse("../fora")).ok).toBe(false);
    expect((await repo.readLesson({ courseId: "curso", lessonId: "../../x" })).ok).toBe(false);
  });

  vaultTest("não escreve fora da raiz com ids maliciosos", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await expect(repo.writeCourse(sampleCourse({ id: "../fora" }))).rejects.toThrow();
    await expect(repo.writeLesson("../fora", sampleLesson())).rejects.toThrow();
    await expect(repo.writeLesson("curso", sampleLesson({ id: "../../x" }))).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
  });

  vaultTest("lista cursos na ordem do outline, com aulas fora dele no fim e planejadas", async (roots) => {
    const { repo } = await setup(roots.make);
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

  vaultTest("aula inválida aparece em issues e o arquivo continua intacto", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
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

  vaultTest("a listagem de um curso só lê os seus arquivos e mantém issues dos outros cursos", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
    await repo.writeCourse(sampleCourse());
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());
    await repo.writeCourse(sampleCourse({ id: "outro" }));
    await writeFile(join(root, "cursos", "outro", "03-filas.md"), "aula inválida");
    await repo.listCourses();
    vi.mocked(readFile).mockClear();

    const { courses, issues } = await repo.listCourses("sistemas-distribuidos");
    expect(courses.map(({ id }) => id)).toEqual(["sistemas-distribuidos"]);
    expect(issues).toEqual([]);
    expect(book.list().map(({ path }) => path)).toEqual(["cursos/outro/03-filas.md"]);
    expect(vi.mocked(readFile).mock.calls.some(([path]) => String(path).includes(join("cursos", "outro")))).toBe(false);
  });

  vaultTest("curso sem COURSE.md, com COURSE.md inválido ou com nome inválido vira issue", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await mkdir(join(root, "cursos", "vazio"), { recursive: true });
    await mkdir(join(root, "cursos", "quebrado"), { recursive: true });
    await writeFile(join(root, "cursos", "quebrado", "COURSE.md"), "---\ntitle: x\n---\n");
    await mkdir(join(root, "cursos", "Nome Ruim"), { recursive: true });

    const { courses, issues } = await repo.listCourses();
    expect(courses).toEqual([]);
    expect(issues.map((i) => i.path).sort()).toEqual(["cursos/Nome Ruim", "cursos/quebrado/COURSE.md", "cursos/vazio/COURSE.md"]);
  });

  vaultTest("arquivo de aula com nome inválido vira issue", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await repo.writeCourse(sampleCourse());
    await writeFile(join(root, "cursos", "sistemas-distribuidos", "Anotacoes.md"), "texto");
    const { issues } = await repo.listCourses();
    expect(issues.map((i) => i.path)).toEqual(["cursos/sistemas-distribuidos/Anotacoes.md"]);
  });

  vaultTest("a issue some quando o arquivo volta a ser válido", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
    await repo.writeCourse(sampleCourse());
    await writeFile(join(root, "cursos", "sistemas-distribuidos", "03-filas.md"), "quebrado");
    await repo.listCourses();
    expect(book.list()).toHaveLength(1);
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());
    expect(book.list()).toEqual([]);
  });

  vaultTest("uma listagem em andamento não regrava issue de aula que acabou de ser corrigida", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
    await repo.writeCourse(sampleCourse());
    await writeFile(join(root, "cursos", "sistemas-distribuidos", "03-filas.md"), "quebrado");

    const listing = repo.listCourses();
    await repo.writeLesson("sistemas-distribuidos", sampleLesson());
    await listing;

    expect(book.list()).toEqual([]);
  });

  describe("cache de parse", () => {
    const lessonPath = (root: string) => join(root, "cursos", "sistemas-distribuidos", "03-filas.md");
    const markdownReads = () => vi.mocked(readFile).mock.calls.filter(([file]) => String(file).endsWith(".md")).length;

    vaultTest("não relê arquivos antigos e inalterados", async (roots) => {
      const { root, repo } = await setup(roots.make);
      await repo.writeCourse(sampleCourse());
      await repo.writeLesson("sistemas-distribuidos", sampleLesson());
      await utimes(lessonPath(root), LONG_AGO, LONG_AGO);
      await utimes(join(root, "cursos", "sistemas-distribuidos", "COURSE.md"), LONG_AGO, LONG_AGO);

      const first = await repo.listCourses();
      vi.mocked(readFile).mockClear();
      const second = await repo.listCourses();

      expect(markdownReads()).toBe(0);
      expect(second).toEqual(first);
    });

    vaultTest("detecta a mudança de um arquivo em cache", async (roots) => {
      const { root, repo } = await setup(roots.make);
      await repo.writeCourse(sampleCourse());
      await repo.writeLesson("sistemas-distribuidos", sampleLesson());
      await utimes(lessonPath(root), LONG_AGO, LONG_AGO);
      await repo.listCourses();

      const edited = (await readFile(lessonPath(root), "utf8")).replace("Filas e idempotência", "Título novo, bem mais longo");
      await writeFile(lessonPath(root), edited);
      const { courses } = await repo.listCourses();

      expect(courses[0]?.lessons[0]?.title).toBe("Título novo, bem mais longo");
    });

    vaultTest("a issue continua aparecendo nas listagens com cache", async (roots) => {
      const { root, book, repo } = await setup(roots.make);
      await repo.writeCourse(sampleCourse());
      await writeFile(lessonPath(root), "quebrado");
      await utimes(lessonPath(root), LONG_AGO, LONG_AGO);
      await utimes(join(root, "cursos", "sistemas-distribuidos", "COURSE.md"), LONG_AGO, LONG_AGO);

      const first = await repo.listCourses();
      vi.mocked(readFile).mockClear();
      const second = await repo.listCourses();

      expect(second.issues).toEqual(first.issues);
      expect(second.issues).toHaveLength(1);
      expect(book.list()).toEqual(second.issues);
      expect(markdownReads()).toBe(0);
    });
  });
});
