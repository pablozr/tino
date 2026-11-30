import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { emptyReviewState } from "@tino/core";
import type { ReviewState } from "@tino/core";
import { createIssueBook } from "../fs/issue-book.ts";
import { createReviewRepo } from "./review.repo.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

const state: ReviewState = {
  version: 1,
  cards: {
    "sistemas-distribuidos/03-filas#check": {
      kind: "texto",
      fsrs: {
        due: "2026-12-02T09:00:00.000Z",
        stability: 3.1,
        difficulty: 5.2,
        elapsedDays: 0,
        scheduledDays: 3,
        learningSteps: 0,
        reps: 1,
        lapses: 0,
        state: 2,
        lastReview: "2026-11-30T09:00:00.000Z",
      },
      pendingAssessmentId: null,
      log: [{ at: "2026-11-30T09:00:00.000Z", rating: 3, assessmentId: "sistemas-distribuidos/03-filas#check@2026-11-30T09:00:00.000Z" }],
    },
  },
};

describe("review.repo", () => {
  it("devolve estado vazio quando não há arquivo e faz ida e volta", async () => {
    const root = await roots.make();
    const repo = createReviewRepo(root, createIssueBook());
    expect(await repo.readReviewState()).toEqual(emptyReviewState());

    await repo.writeReviewState(state);
    expect(await repo.readReviewState()).toEqual(state);
    expect(await readdir(root)).toEqual(["revisao.json"]);
  });

  it("estado inválido é guardado ao lado e vira issue, sem ser sobrescrito", async () => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createReviewRepo(root, book);
    await writeFile(join(root, "revisao.json"), '{"version":1,"cards":{"chave ruim":{}}}');

    expect(await repo.readReviewState()).toEqual(emptyReviewState());
    const names = await readdir(root);
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^revisao\.invalid-.*\.json$/);
    expect(book.list()[0]?.path).toBe("revisao.json");
  });
});
