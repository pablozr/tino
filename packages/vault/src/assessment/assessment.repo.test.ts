import { readdir, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { toLocalDate } from "@tino/core";
import type { Assessment } from "@tino/core";
import { createIssueBook } from "../fs/issue-book.ts";
import { createAssessmentRepo } from "./assessment.repo.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

function assessment(answeredAt: string, overrides: Partial<Assessment> = {}): Assessment {
  return {
    id: `sistemas-distribuidos/03-filas#exercise@${answeredAt}`,
    item: { target: "exercise", courseId: "sistemas-distribuidos", lessonId: "03-filas" },
    answer: { option: 2, text: "A chave evita efeito duplo." },
    answeredAt,
    elapsedMs: 4200,
    status: "pendente",
    score: null,
    option: { chosen: 2, expected: 2, correct: true },
    criteria: [],
    gradedBy: null,
    gradedAt: null,
    ...overrides,
  };
}

describe("assessment.repo", () => {
  it("devolve vazio sem a pasta e faz ida e volta no arquivo do dia local", async () => {
    const root = await roots.make();
    const repo = createAssessmentRepo(root, createIssueBook());
    expect(await repo.listAssessments()).toEqual([]);

    const a = assessment("2026-11-30T12:00:00.000Z");
    await repo.saveAssessment(a);
    expect(await repo.listAssessments()).toEqual([a]);
    expect(await readdir(join(root, "avaliacoes"))).toEqual([`${toLocalDate(new Date(a.answeredAt))}.json`]);
  });

  it("salvar de novo o mesmo id substitui em vez de duplicar", async () => {
    const root = await roots.make();
    const repo = createAssessmentRepo(root, createIssueBook());
    const pending = assessment("2026-11-30T12:00:00.000Z");
    await repo.saveAssessment(pending);
    await repo.saveAssessment(assessment("2026-11-30T12:05:00.000Z"));
    const graded = { ...pending, status: "corrigida" as const, score: 100, gradedBy: { by: "core" as const }, gradedAt: "2026-11-30T12:00:01.000Z" };
    await repo.saveAssessment(graded);

    const all = await repo.listAssessments();
    expect(all).toHaveLength(2);
    expect(all[0]).toEqual(graded);
  });

  it("filtra por intervalo de datas", async () => {
    const root = await roots.make();
    const repo = createAssessmentRepo(root, createIssueBook());
    const early = assessment("2026-11-10T12:00:00.000Z");
    const late = assessment("2026-11-20T12:00:00.000Z");
    await repo.saveAssessment(early);
    await repo.saveAssessment(late);

    expect(await repo.listAssessments({ from: "2026-11-15" })).toEqual([late]);
    expect(await repo.listAssessments({ to: "2026-11-15" })).toEqual([early]);
  });

  it("arquivo do dia inválido vai para a quarentena e vira issue", async () => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createAssessmentRepo(root, book);
    await mkdir(join(root, "avaliacoes"));
    await writeFile(join(root, "avaliacoes", "2026-11-30.json"), '{"version":1,"date":"2026-11-30","assessments":[{}]}');

    expect(await repo.listAssessments()).toEqual([]);
    const names = await readdir(join(root, "avaliacoes"));
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^2026-11-30\.invalid-.*\.json$/);
    expect(book.list()[0]?.path).toBe("avaliacoes/2026-11-30.json");
  });
});
