import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import type { Progress } from "../progress/progress.types.ts";
import {
  buildFallbackSession,
  canReplaceSession,
  firstPendingItem,
  materializeDraft,
  pickNextLesson,
  pickRecallSource,
  remainingItems,
  setItemStatus,
} from "./session.rules.ts";
import { todaySessionSchema } from "./session.schema.ts";

const progress = (entries: Record<string, string> = {}): Progress => ({
  version: 1,
  lessons: Object.fromEntries(Object.entries(entries).map(([k, completedAt]) => [k, { completedAt }])),
});

const check = { question: "Pergunta?", answer: "Resposta." };

describe("pickNextLesson", () => {
  const courses = [sampleSummary("alfa", ["01-a", "02-b"]), sampleSummary("beta", ["01-x", "02-y"])];

  it("pula as concluídas no curso corrente", () => {
    const next = pickNextLesson(courses, progress({ "beta/01-x": "2026-11-29T10:00:00.000Z" }), "beta");
    expect(next?.ref).toEqual({ courseId: "beta", lessonId: "02-y" });
    expect(next?.courseTitle).toBe("Curso beta");
  });

  it("respeita o curso corrente mesmo com atividade em outro", () => {
    const next = pickNextLesson(courses, progress({ "alfa/01-a": "2026-11-29T10:00:00.000Z" }), "beta");
    expect(next?.ref.courseId).toBe("beta");
  });

  it("sem curso corrente usa o de atividade mais recente, depois o primeiro por id", () => {
    const done = progress({ "alfa/01-a": "2026-11-20T10:00:00.000Z", "beta/01-x": "2026-11-29T10:00:00.000Z" });
    expect(pickNextLesson(courses, done)?.ref).toEqual({ courseId: "beta", lessonId: "02-y" });
    expect(pickNextLesson(courses, progress())?.ref).toEqual({ courseId: "alfa", lessonId: "01-a" });
  });

  it("cai para outro curso quando o corrente terminou", () => {
    const done = progress({ "alfa/01-a": "2026-11-20T10:00:00.000Z", "alfa/02-b": "2026-11-21T10:00:00.000Z" });
    expect(pickNextLesson(courses, done, "alfa")?.ref.courseId).toBe("beta");
  });

  it("devolve null sem aulas pendentes", () => {
    expect(pickNextLesson([], progress())).toBeNull();
    expect(pickNextLesson([sampleSummary("vazio", [], ["01-so-planejada"])], progress())).toBeNull();
    expect(pickNextLesson([sampleSummary("a", ["01-a"])], progress({ "a/01-a": "2026-11-20T10:00:00.000Z" }))).toBeNull();
  });
});

describe("pickRecallSource", () => {
  it("devolve a última concluída por completedAt", () => {
    const p = progress({ "alfa/01-a": "2026-11-20T10:00:00.000Z", "beta/03b-z": "2026-11-28T09:00:00.000Z" });
    expect(pickRecallSource(p)).toEqual({ courseId: "beta", lessonId: "03b-z" });
    expect(pickRecallSource(progress())).toBeNull();
  });
});

describe("buildFallbackSession", () => {
  const nextLesson = pickNextLesson([sampleSummary("alfa", ["01-a", "02-b"])], progress())!;

  it("com aula concluída: revisão primeiro (3 min) e depois a aula", () => {
    const s = buildFallbackSession({
      date: "2026-11-30",
      nextLesson,
      recall: { ref: { courseId: "alfa", lessonId: "00-zero" }, title: "Zero", check },
      reason: "O orientador não respondeu.",
    });
    expect(s.source).toBe("fallback");
    expect(s.items.map((i) => [i.kind, i.minutes, i.status])).toEqual([["recall", 3, "pending"], ["lesson", 15, "pending"]]);
    expect(s.rationale).toBe("Sessão montada pelo app: pergunta sobre a última aula e a próxima aula de Curso alfa.");
    expect(s.notice).toBe("O orientador não respondeu.");
    expect(todaySessionSchema.safeParse(s).success).toBe(true);
  });

  it("sem aula concluída não há item de revisão", () => {
    const s = buildFallbackSession({ date: "2026-11-30", nextLesson, recall: null, reason: null });
    expect(s.items.map((i) => i.kind)).toEqual(["lesson"]);
    expect(s.notice).toBeNull();
    expect(todaySessionSchema.safeParse(s).success).toBe(true);
  });

  it("sem nenhuma aula devolve sessão vazia", () => {
    const s = buildFallbackSession({ date: "2026-11-30", nextLesson: null, recall: null, reason: null });
    expect(s.items).toEqual([]);
  });
});

describe("materializeDraft", () => {
  const courses = [sampleSummary("alfa", ["01-a", "02-b"])];
  const ref = (lessonId: string) => ({ courseId: "alfa", lessonId });

  it("preenche títulos e minutos a partir das aulas reais", () => {
    const result = materializeDraft(
      { rationale: "Porque sim.", items: [{ kind: "recall", lessonRef: ref("01-a"), ...check }, { kind: "lesson", lessonRef: ref("02-b") }] },
      courses,
      "2026-11-30",
      25,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.source).toBe("agent");
      expect(result.value.items.map((i) => [i.id, i.minutes])).toEqual([["recall-1", 3], ["lesson-1", 15]]);
      expect(result.value.items[1]?.title).toBe("Aula 02-b");
      expect(todaySessionSchema.safeParse(result.value).success).toBe(true);
    }
  });

  it("recusa aula inexistente ou ainda não escrita", () => {
    const missing = materializeDraft({ rationale: "x", items: [{ kind: "lesson", lessonRef: ref("09-nada") }] }, courses, "2026-11-30", 25);
    expect(!missing.ok && missing.error.message).toContain("alfa/09-nada");
    const planned = sampleSummary("beta", [], ["01-plan"]);
    const notWritten = materializeDraft({ rationale: "x", items: [{ kind: "lesson", lessonRef: { courseId: "beta", lessonId: "01-plan" } }] }, [planned], "2026-11-30", 25);
    expect(notWritten.ok).toBe(false);
  });

  it("recusa tempo acima de dailyMinutes + 5", () => {
    const draft = { rationale: "x", items: [{ kind: "lesson" as const, lessonRef: ref("01-a") }, { kind: "lesson" as const, lessonRef: ref("02-b") }] };
    expect(materializeDraft(draft, courses, "2026-11-30", 20).ok).toBe(false);
    expect(materializeDraft(draft, courses, "2026-11-30", 25).ok).toBe(true);
  });
});

describe("itens da sessão", () => {
  const session = buildFallbackSession({
    date: "2026-11-30",
    nextLesson: pickNextLesson([sampleSummary("alfa", ["01-a"])], progress())!,
    recall: { ref: { courseId: "alfa", lessonId: "00-zero" }, title: "Zero", check },
    reason: null,
  });

  it("canReplaceSession só é verdadeiro sem item concluído", () => {
    expect(canReplaceSession(session)).toBe(true);
    const marked = setItemStatus(session, "recall-1", "skipped");
    expect(marked.ok && canReplaceSession(marked.value)).toBe(true);
    const done = setItemStatus(session, "recall-1", "done");
    expect(done.ok && canReplaceSession(done.value)).toBe(false);
  });

  it("setItemStatus recusa id desconhecido, e remaining e first acompanham o status", () => {
    expect(setItemStatus(session, "nada", "done").ok).toBe(false);
    expect(remainingItems(session)).toBe(2);
    expect(firstPendingItem(session)?.id).toBe("recall-1");
    const done = setItemStatus(session, "recall-1", "done");
    if (!done.ok) throw new Error("esperado ok");
    expect(remainingItems(done.value)).toBe(1);
    expect(firstPendingItem(done.value)?.id).toBe("lesson-1");
    expect(session.items[0]?.status).toBe("pending");
  });
});
