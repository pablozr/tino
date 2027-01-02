import * as fs from "node:fs/promises";
import { mkdir, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, vi } from "vitest";
import { directionFileSample } from "../../../core/src/direction/direction.test-data.ts";
import { createFileVault } from "../create-file-vault.ts";
import { sampleCourse, sampleLesson, sampleSession, vaultTest } from "../testing/vault.test-data.ts";
import { createBackups } from "./backup.ts";

// Só para parar a restauração no meio; o resto é o disco de verdade.
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return { ...real, rename: vi.fn(real.rename) };
});

const AT = "2026-11-30T10:00:00.000Z";
const ref = { courseId: "sistemas-distribuidos", lessonId: "03-filas" };
const key = `${ref.courseId}/${ref.lessonId}`;

/** Um arquivo de cada tipo que o Tino grava, com tudo o que os dados novos guardam. */
async function fill(root: string) {
  const vault = createFileVault({ root });
  await vault.writeCourse(sampleCourse());
  await vault.writeLesson(ref.courseId, sampleLesson());
  await vault.writeProfile({ updatedAt: "2026-11-30", repos: [], body: "Perfil." });
  await vault.writePlan({ dailyMinutes: 30, body: "Plano." });
  await vault.writeProgress({ version: 1, lessons: { [key]: { completedAt: AT } } });
  await vault.writeStepAnswers({ version: 1, lessons: { [key]: { um: { asked: "pergunta", prediction: "skipped", check: 2, second: 1, at: { prediction: AT, check: AT, second: AT } } } } });
  await vault.writeStudies({ version: 1, archived: ["antigo"] });
  await vault.writeRoutine({ version: 1, days: [{ weekday: 1, cue: "Depois do jantar", time: "20:00", minutes: 20, since: "2026-11-30" }], slack: 0, closedWeek: "2026-11-23" }, null);
  await vault.writeReviewState({
    version: 1,
    cards: { [`${key}#um`]: { kind: "texto", pendingAssessmentId: "r1", log: [{ at: AT, rating: 3, assessmentId: "r0" }], fsrs: { due: AT, stability: 1, difficulty: 1, elapsedDays: 0, scheduledDays: 1, learningSteps: 0, reps: 1, lapses: 0, state: 2, lastReview: AT } } },
  });
  await vault.saveAssessment({
    id: "r1", item: { target: "card", ...ref, cardId: "um" }, variant: true, answer: { text: "minha resposta", confidence: "acho" }, answeredAt: AT,
    elapsedMs: 900, status: "pendente", score: null, option: null, criteria: [], gradedBy: null, gradedAt: null,
  });
  await vault.addDirection(directionFileSample({ chosen: { directionId: "dados", at: AT, courseId: "dados", closed: { at: AT, outcome: "adjust" } } }));
  await vault.addSaved({ kind: "note", url: null, title: "Uma nota", savedAt: AT, status: "open", resolvedAt: null, courseId: null, ref: null });
  await vault.appendConversation("2026-11-30", { at: AT, role: "user", text: "Não entendi." });
  await vault.appendCourseConversation(ref.courseId, { at: AT, role: "user", text: "E as filas?" });
  await vault.writeToday(sampleSession("2026-11-29"));
  await vault.archiveToday();
  await vault.writeToday(sampleSession());
  return vault;
}

const everything = async (root: string) => {
  const names = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort();
  return new Map(await Promise.all(names.map(async (name) => [name, await readFile(name, "utf8")] as const)));
};
const readAll = async (root: string) => {
  const vault = createFileVault({ root });
  return {
    courses: await vault.listCourses(), lesson: await vault.readLesson(ref), profile: await vault.readProfile(), plan: await vault.readPlan(),
    progress: await vault.readProgress(), steps: await vault.readStepAnswers(), studies: await vault.readStudies(), routine: await vault.readRoutine(),
    review: await vault.readReviewState(), assessments: await vault.listAssessments(), directions: await vault.listDirections(), saved: await vault.listSaved(),
    sessions: await vault.listSessions("2026-01-01"), today: await vault.readToday(),
    conversation: await vault.readConversation("2026-11-30"), courseConversation: await vault.readCourseConversation(ref.courseId), issues: vault.issues(),
  };
};

describe("ida e volta do histórico completo", { timeout: 60_000 }, () => {
  const setup = async (base: string) => {
    // O cofre grava pelo caminho completo; o temporário pode vir com nome curto do Windows (RUNNER~1).
    const root = join(await realpath(base), "estudos");
    await mkdir(root);
    const day = { now: new Date(2026, 11, 1, 10) };
    return { root, day, backups: createBackups({ root, dir: join(base, "backups"), now: () => day.now, log: () => {} }) };
  };
  const ruin = async (root: string, files: Iterable<string>) => {
    let n = 0;
    for (const file of files) await (++n % 2 ? rm(file) : writeFile(file, "estragado"));
    await rm(join(root, "rumos"), { recursive: true });
  };

  vaultTest("volta cada arquivo byte a byte, também depois de parar no meio", async (roots) => {
    const { root, backups } = await setup(await roots.make());
    await fill(root);
    const files = await everything(root);
    const before = await readAll(root);
    expect(before.issues).toEqual([]);
    expect(before.directions[0]?.chosen?.closed?.outcome).toBe("adjust");
    await backups.ensureDaily();
    await ruin(root, files.keys());

    const { rename } = await vi.importActual<typeof fs>("node:fs/promises");
    let swaps = 0;
    vi.mocked(fs.rename).mockImplementation(async (from, to) => {
      if (String(to).startsWith(root) && ++swaps === 5) throw Object.assign(new Error("EACCES"), { code: "EACCES" });
      return rename(from, to);
    });
    try {
      await expect(backups.restore("2026-12-01")).rejects.toThrow("EACCES");
    } finally {
      vi.mocked(fs.rename).mockImplementation(rename);
    }
    expect(await backups.restore("2026-12-01")).toBe(true);
    expect(await everything(root)).toEqual(files);
    expect(await readAll(root)).toEqual(before);
  });

  vaultTest("campo de versão futura em cada JSON volta igual e não impede a leitura", async (roots) => {
    const { root, backups } = await setup(await roots.make());
    await fill(root);
    const before = await readAll(root);
    for (const [file, text] of await everything(root)) if (file.endsWith(".json")) await writeFile(file, JSON.stringify({ ...(JSON.parse(text) as object), doFuturo: { a: 1 } }));
    const files = await everything(root);
    await backups.ensureDaily();
    await ruin(root, files.keys());
    await backups.restore("2026-12-01");
    expect(await everything(root)).toEqual(files);
    const after = await readAll(root);
    // A revisão da rotina é o hash do arquivo, que mudou.
    expect({ ...after, routine: after.routine.routine }).toEqual({ ...before, routine: before.routine.routine });
  });

  vaultTest("cópia de versão antiga, sem os arquivos novos, volta e deixa no lugar o que ela não tinha", async (roots) => {
    const { root, day, backups } = await setup(await roots.make());
    const old = createFileVault({ root });
    await old.writeProfile({ updatedAt: "2026-11-30", repos: [], body: "Perfil antigo." });
    await old.writeProgress({ version: 1, lessons: {} });
    await backups.ensureDaily();
    day.now = new Date(2026, 11, 2, 10);
    await fill(root);
    const latest = await readAll(root);
    await backups.restore("2026-12-01");
    const after = await readAll(root);
    expect(after.profile?.body).toContain("Perfil antigo.");
    expect(after.progress.lessons).toEqual({});
    expect({ ...after, profile: null, progress: null }).toEqual({ ...latest, profile: null, progress: null });

    const saved = (await backups.list()).find((copy) => copy.kind === "pre_restore");
    await backups.restore(saved!.id);
    expect(await readAll(root)).toEqual(latest);
  });
});
