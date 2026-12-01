import { describe, expect, it } from "vitest";
import { chatRequestSchema } from "./api.schema.ts";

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
