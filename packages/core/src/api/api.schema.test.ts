import { describe, expect, it } from "vitest";
import { chatRequestSchema, followUpRequestSchema, submitExerciseRequestSchema } from "./api.schema.ts";

const chat = (context: unknown) => chatRequestSchema.safeParse({ message: "oi", context });

describe("chatRequestSchema", () => {
  it("aceita o estudo sozinho e com uma aula do mesmo curso", () => {
    expect(chat({ courseId: "alfa" }).success).toBe(true);
    expect(chat({ courseId: "alfa", lessonRef: { courseId: "alfa", lessonId: "01-a" } }).success).toBe(true);
  });

  it("recusa a aula de outro curso", () => {
    const result = chat({ courseId: "alfa", lessonRef: { courseId: "beta", lessonId: "01-a" } });
    expect(result.success).toBe(false);
  });

  it("recusa um id de curso inválido", () => {
    expect(chat({ courseId: "../x" }).success).toBe(false);
  });
});

describe("submitExerciseRequestSchema", () => {
  it("exige a certeza da resposta", () => {
    expect(submitExerciseRequestSchema.safeParse({ text: "x", elapsedMs: 1 }).success).toBe(false);
    expect(submitExerciseRequestSchema.safeParse({ text: "x", elapsedMs: 1, confidence: "talvez" }).success).toBe(false);
    expect(submitExerciseRequestSchema.safeParse({ text: "x", elapsedMs: 1, confidence: "chute" }).success).toBe(true);
  });
});

describe("followUpRequestSchema", () => {
  it("aceita o texto ou pular", () => {
    expect(followUpRequestSchema.safeParse({ text: "porque sim" }).success).toBe(true);
    expect(followUpRequestSchema.safeParse({ skip: true }).success).toBe(true);
  });

  it("recusa corpo vazio, texto em branco e skip falso", () => {
    expect(followUpRequestSchema.safeParse({}).success).toBe(false);
    expect(followUpRequestSchema.safeParse({ text: "  " }).success).toBe(false);
    expect(followUpRequestSchema.safeParse({ skip: false }).success).toBe(false);
  });
});
