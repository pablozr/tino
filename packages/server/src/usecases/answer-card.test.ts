import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dueCards } from "@tino/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { answerCard } from "./answer-card.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "./ensure-today.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());
const now = () => new Date(2026, 10, 30, 12, 0, 0);
const ref = { courseId: "exemplo", lessonId: "01-primeira" };

const cards = `cards:
  - id: sel
    kind: selecao
    prompt: Qual vale?
    options:
      - Uma
      - Duas
    rubric:
      expectedOption: 2
      criteria:
        - Escolhe Duas
  - id: txt-a
    kind: texto
    prompt: Explique A.
    rubric:
      criteria:
        - Cita A
  - id: txt-b
    kind: texto
    prompt: Explique B.
    rubric:
      criteria:
        - Cita B
`;

/** A aula 01 com três cartões (um de seleção, dois de texto) e a sessão de reserva do dia, que traz a revisão. */
async function setup() {
  const { vault, root } = await vaults.make();
  const file = join(root, "cursos", "exemplo", "01-primeira.md");
  await writeFile(file, (await readFile(file, "utf-8")).replace("check:", `${cards}check:`));
  await createEnsureToday({ vault, tutor: createScriptedTutor({ session: { error: "limit" } }), now, log: () => {}, serialize: createSerialQueue() }).ensure();
  const gradePending = vi.fn(async () => {});
  return { vault, root, deps: { vault, now, gradePending, log: () => {} }, gradePending };
}

describe("answerCard", () => {
  it.each([
    { name: "certa e rápida", option: 2, elapsedMs: 5000, score: 100, rating: 4 },
    { name: "certa e lenta", option: 2, elapsedMs: 30_000, score: 100, rating: 3 },
    { name: "errada", option: 1, elapsedMs: 5000, score: 0, rating: 1 },
  ])("seleção $name é corrigida pelo core e reagenda o cartão", async ({ option, elapsedMs, score, rating }) => {
    const { vault, deps } = await setup();
    const { assessment, rubric } = await answerCard(deps, { ...ref, cardId: "sel", option, text: "", elapsedMs, confidence: "acho" });

    expect(assessment).toMatchObject({ status: "corrigida", score, gradedBy: { by: "core" }, elapsedMs });
    expect(rubric.expectedOption).toBe(2);
    const card = (await vault.readReviewState()).cards["exemplo/01-primeira#sel"];
    expect(card?.log).toMatchObject([{ rating, assessmentId: assessment.id }]);
    expect(card?.pendingAssessmentId).toBeNull();
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("seleção certa e rápida marcada como chute limita o cartão a Hard e grava a certeza", async () => {
    const { vault, deps } = await setup();
    const { assessment } = await answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 5000, confidence: "chute" });
    expect(assessment).toMatchObject({ score: 100, answer: { option: 2, confidence: "chute" } });
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log[0]?.rating).toBe(2);
  });

  it("seleção errada com padrão declarado grava o erro vindo da opção", async () => {
    const { vault, root, deps } = await setup();
    const file = join(root, "cursos", "exemplo", "01-primeira.md");
    const marked = "      expectedOption: 2\n      misconceptions:\n        - option: 1\n          id: x-y\n          label: L\n      criteria:\n        - Escolhe Duas";
    await writeFile(file, (await readFile(file, "utf-8")).replace("      expectedOption: 2\n      criteria:\n        - Escolhe Duas", marked));
    const { assessment } = await answerCard(deps, { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 1000, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", mistake: { id: "x-y", label: "L", source: "opcao" } });
    expect(await vault.listAssessments()).toEqual([assessment]);
  });

  it("texto fica pendente e fora da fila, sem chamar o corretor, e o cartão vira respondido", async () => {
    const { vault, deps, gradePending } = await setup();
    const { assessment } = await answerCard(deps, { ...ref, cardId: "txt-a", text: " minha resposta ", elapsedMs: 4000, confidence: "acho" });

    expect(assessment).toMatchObject({ status: "pendente", score: null, answer: { text: "minha resposta" } });
    const state = await vault.readReviewState();
    expect(state.cards["exemplo/01-primeira#txt-a"]).toMatchObject({ pendingAssessmentId: assessment.id, log: [] });
    expect(dueCards(state, now(), new Set())).not.toContain("exemplo/01-primeira#txt-a");
    const review = (await vault.readToday())!.items[0];
    expect(review?.kind === "review" && review.cards.map((c) => c.status)).toEqual(["pending", "answered", "pending"]);
    expect(review?.status).toBe("pending");
    expect(gradePending).not.toHaveBeenCalled();
  });

  it("texto vazio vale 0 pelo core (Again), sem ficar pendente", async () => {
    const { vault, deps } = await setup();
    const { assessment } = await answerCard(deps, { ...ref, cardId: "txt-a", text: "  ", elapsedMs: 4000, confidence: "acho" });
    expect(assessment).toMatchObject({ status: "corrigida", score: 0, gradedBy: { by: "core" } });
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#txt-a"]?.log[0]?.rating).toBe(1);
  });

  it("o último cartão fecha o item e dispara o lote uma vez, sem esperar por ele", async () => {
    const { vault, deps, gradePending } = await setup();
    gradePending.mockImplementation(() => new Promise<void>(() => {}));
    await answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1000, confidence: "acho" });
    await answerCard(deps, { ...ref, cardId: "txt-a", text: "a", elapsedMs: 1000, confidence: "acho" });
    expect(gradePending).not.toHaveBeenCalled();
    await answerCard(deps, { ...ref, cardId: "txt-b", text: "b", elapsedMs: 1000, confidence: "acho" });

    expect(gradePending).toHaveBeenCalledTimes(1);
    expect((await vault.readToday())!.items[0]?.status).toBe("done");
  });

  it("falha do lote em segundo plano só vai para o log", async () => {
    const { deps, gradePending } = await setup();
    const log = vi.fn();
    gradePending.mockRejectedValue(new Error("boom"));
    for (const cardId of ["sel", "txt-a", "txt-b"]) await answerCard({ ...deps, log }, { ...ref, cardId, option: cardId === "sel" ? 2 : undefined, text: "x", elapsedMs: 1, confidence: "acho" });
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith("gradePending falhou: boom"));
  });

  it("reenviar devolve a avaliação gravada sem mexer no agendamento", async () => {
    const { vault, deps } = await setup();
    const first = await answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1000, confidence: "acho" });
    const second = await answerCard(deps, { ...ref, cardId: "sel", option: 1, text: "", elapsedMs: 9, confidence: "acho" });

    expect(second.assessment).toEqual(first.assessment);
    expect((await vault.readReviewState()).cards["exemplo/01-primeira#sel"]?.log).toHaveLength(1);
    expect(await vault.listAssessments()).toHaveLength(1);
  });

  it("cartão fora da revisão de hoje dá 409, aula inexistente 404 e opção fora do intervalo 400", async () => {
    const { vault, deps } = await setup();
    await expect(answerCard(deps, { ...ref, cardId: "nao-existe", text: "", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 409, code: "conflict" });
    await expect(answerCard(deps, { courseId: "exemplo", lessonId: "02-segunda", cardId: "check", text: "x", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 409 });
    await expect(answerCard(deps, { courseId: "exemplo", lessonId: "09-nada", cardId: "check", text: "x", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 404 });
    await expect(answerCard(deps, { ...ref, cardId: "sel", option: 3, text: "", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 400 });

    await vault.archiveToday();
    await expect(answerCard(deps, { ...ref, cardId: "sel", option: 2, text: "", elapsedMs: 1, confidence: "acho" })).rejects.toMatchObject({ status: 409 });
  });
});
