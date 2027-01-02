import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { WeekClosing as Closing } from "@tino/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WeekClosing } from "./WeekClosing.tsx";

const closing: Closing = { week: "2026-12-28", revision: "r", weekdays: [1], studied: 1, agreed: { total: 1, studied: 1 }, lessons: 0, fulfilled: true, drop: null };
const lessonRef = { courseId: "sd", lessonId: "02-filas" };
const render = (value: Closing) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><WeekClosing closing={value} /></QueryClientProvider>);

describe("WeekClosing", () => {
  it("cita o que firmou e o que ainda falha, com o caminho para rever a aula", () => {
    const html = render({ ...closing, firmed: { lessonRef, cardId: "c1", prompt: "Para que serve a chave?" }, failing: { lessonRef, cardId: "c2", prompt: "Que garantia a fila dá?" } });
    expect(html).toContain("passou a acertar:");
    expect(html).toContain("Para que serve a chave?");
    expect(html).toContain("O que ainda falha:");
    expect(html).toContain('href="#/aula/sd/02-filas"');
    expect(html).toContain("Rever a aula");
  });

  it("mostra o código das perguntas sem as crases", () => {
    const html = render({ ...closing, firmed: { lessonRef, cardId: "c1", prompt: "O que `ack` confirma?" }, failing: { lessonRef, cardId: "c2", prompt: "E o `nack`?" } });
    expect(html).toMatch(/<code[^>]*>ack<\/code>/);
    expect(html).toMatch(/<code[^>]*>nack<\/code>/);
    expect(html).not.toContain("`");
  });

  it("sem caso, não diz nada a mais", () => {
    const html = render(closing);
    expect(html).not.toContain("acertar");
    expect(html).not.toContain("falha");
    expect(html).not.toContain("Rever a aula");
  });
});
