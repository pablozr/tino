import { describe, expect, it } from "vitest";
import { sampleLesson } from "../lesson/lesson.test-data.ts";
import { formatCourseMarkdown, parseCourseMarkdown } from "./course.format.ts";
import { summarizeCourse } from "./course.rules.ts";
import type { Course } from "./course.types.ts";

const course: Course = {
  id: "sistemas-distribuidos",
  title: "Sistemas distribuídos",
  goal: "Projetar serviços resilientes",
  createdAt: "2026-11-30",
  outline: [
    { id: "01-introducao", title: "Introdução", minutes: 10 },
    { id: "02-consistencia", title: "Consistência" },
    { id: "03-filas", title: "Filas" },
  ],
  description: "Curso sobre o essencial.",
};

describe("curso", () => {
  it("faz ida e volta", () => {
    expect(parseCourseMarkdown(course.id, formatCourseMarkdown(course))).toEqual({ ok: true, value: course });
  });

  it("aceita descrição vazia e recusa aula repetida no outline", () => {
    const vazio = { ...course, description: "" };
    expect(parseCourseMarkdown(course.id, formatCourseMarkdown(vazio))).toEqual({ ok: true, value: vazio });
    const repetido = { ...course, outline: [...course.outline, course.outline[0]!] };
    const parsed = parseCourseMarkdown(course.id, formatCourseMarkdown(repetido));
    expect(!parsed.ok && parsed.error.message).toContain("01-introducao");
  });

  it("resume o curso: escritas na ordem do outline, extras no fim, planejadas à parte", () => {
    const lessons = [
      sampleLesson({ id: "03b-outbox" }),
      sampleLesson({ id: "02-consistencia" }),
      sampleLesson({ id: "03-filas" }),
      sampleLesson({ id: "03a-extra" }),
    ];
    const summary = summarizeCourse(course, lessons);
    expect(summary.lessons.map((l) => l.id)).toEqual(["02-consistencia", "03-filas", "03a-extra", "03b-outbox"]);
    expect(summary.planned.map((p) => p.id)).toEqual(["01-introducao"]);
    expect(summary.total).toBe(5);
    expect(summary.lessons.every((l) => l.written)).toBe(true);
  });

  it("ordena 03- antes de 03b- por string", () => {
    const summary = summarizeCourse({ ...course, outline: [] }, [sampleLesson({ id: "03b-outbox" }), sampleLesson({ id: "03-filas" })]);
    expect(summary.lessons.map((l) => l.id)).toEqual(["03-filas", "03b-outbox"]);
  });

  describe("conceitos no plano", () => {
    const withConcepts: Course = {
      ...course,
      outline: [
        { id: "01-introducao", title: "Introdução", concepts: [{ id: "replicacao", label: "Replicação" }] },
        {
          id: "02-consistencia",
          title: "Consistência",
          concepts: [
            { id: "quorum", label: "Quórum", requires: ["replicacao"] },
            { id: "leitura-quorum", label: "Leitura por quórum", requires: ["quorum"] },
          ],
        },
        { id: "03-filas", title: "Filas" },
      ],
    };
    const parse = (outline: Course["outline"]) => parseCourseMarkdown(course.id, formatCourseMarkdown({ ...course, outline }));

    it("faz ida e volta com concepts", () => {
      expect(parseCourseMarkdown(course.id, formatCourseMarkdown(withConcepts))).toEqual({ ok: true, value: withConcepts });
    });

    it("recusa conceito repetido entre itens", () => {
      const outline = [withConcepts.outline[0]!, { id: "02-consistencia", title: "Consistência", concepts: [{ id: "replicacao", label: "Outra" }] }];
      const parsed = parse(outline);
      expect(!parsed.ok && parsed.error.message).toContain("replicacao");
    });

    it("recusa requires para frente ou inexistente", () => {
      const forward = parse([
        { id: "01-introducao", title: "Introdução", concepts: [{ id: "a", label: "A", requires: ["b"] }] },
        { id: "02-consistencia", title: "Consistência", concepts: [{ id: "b", label: "B" }] },
      ]);
      expect(!forward.ok && forward.error.message).toContain("b precisa ser declarado antes de a");
      const missing = parse([{ id: "01-introducao", title: "Introdução", concepts: [{ id: "a", label: "A", requires: ["zzz"] }] }]);
      expect(missing.ok).toBe(false);
    });

    it("recusa requires repetido e conceito repetido no mesmo item", () => {
      const dupRequires = parse([
        { id: "01-introducao", title: "Introdução", concepts: [{ id: "a", label: "A" }] },
        { id: "02-consistencia", title: "Consistência", concepts: [{ id: "b", label: "B", requires: ["a", "a"] }] },
      ]);
      expect(dupRequires.ok).toBe(false);
      const dupInItem = parse([
        { id: "01-introducao", title: "Introdução", concepts: [{ id: "a", label: "A" }, { id: "a", label: "A2" }] },
      ]);
      expect(dupInItem.ok).toBe(false);
    });

    it("aceita requires para id anterior no mesmo item e curso sem concepts", () => {
      expect(parseCourseMarkdown(course.id, formatCourseMarkdown(withConcepts)).ok).toBe(true);
      expect(parseCourseMarkdown(course.id, formatCourseMarkdown(course)).ok).toBe(true);
    });
  });
});
