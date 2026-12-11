import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileVault } from "@tino/vault";
import { sampleCourse, sampleLesson } from "./eval.test-data.ts";

/** Pasta `fixtures/vaults` temporária com um vault `tiny`: curso de 3 aulas (duas escritas) e plano de 20 minutos. */
export async function createTinyFixtures() {
  const dir = await mkdtemp(join(tmpdir(), "tino-fixtures-"));
  const dispose = () => rm(dir, { recursive: true, force: true });
  try {
    const vault = createFileVault({ root: join(dir, "tiny") });
    await vault.writeCourse(sampleCourse());
    await vault.writeLesson("sistemas-distribuidos", sampleLesson({ id: "01-intro", title: "Introdução", concepts: ["intro"] }));
    await vault.writeLesson("sistemas-distribuidos", sampleLesson({ id: "02-consistencia", title: "Consistência", concepts: ["consistencia"] }));
    await vault.writePlan({ currentCourse: "sistemas-distribuidos", dailyMinutes: 20, body: "Plano de teste.\n" });
    await vault.writeProgress({ version: 1, lessons: { "sistemas-distribuidos/01-intro": { completedAt: "2026-12-09T10:00:00-03:00" } } });
  } catch (error) {
    await dispose();
    throw error;
  }
  return { dir, dispose };
}
