import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TodayEmpty } from "./TodayEmpty.tsx";

const render = (needsInterview: boolean, hasCourse: boolean) =>
  renderToStaticMarkup(<TodayEmpty needsInterview={needsInterview} hasCourse={hasCourse} onStart={() => {}} />);

describe("TodayEmpty", () => {
  it("sem curso, diz que não há aula escrita", () => {
    const html = render(false, false);
    expect(html).toContain("Nenhuma aula escrita ainda.");
    expect(html).toContain("Começar a conversa");
  });

  it("com curso e nada pendente, não diz que faltam aulas", () => {
    const html = render(false, true);
    expect(html).toContain("Nada pendente hoje. Peça a próxima aula ao orientador.");
    expect(html).not.toContain("Nenhuma aula escrita");
  });

  it("antes da entrevista, pede a conversa com o orientador", () => {
    expect(render(true, true)).toContain("O orientador ainda não te conhece.");
  });
});
