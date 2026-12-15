import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../../language/language.ts";
import { Activity } from "./Activity.tsx";

const steps = [
  { kind: "read" as const, label: "Leu a aula", detail: "cursos/x/01.md", ok: true, ms: 1200 },
  { kind: "search" as const, label: "Buscou nas suas notas" },
];

describe("Activity", () => {
  it("ao vivo fica aberto, mostra Pensando, os passos e o pensamento", () => {
    const html = renderToStaticMarkup(<Activity steps={steps} thinking="Vou olhar a aula." ms={0} busy startedAt={0} />);
    expect(html).toContain("<details");
    expect(html).toContain("open");
    expect(html).toContain("Pensando…");
    expect(html).toContain("Leu a aula");
    expect(html).toContain("cursos/x/01.md");
    expect(html).toContain("1,2 s");
    expect(html).toContain("Vou olhar a aula.");
  });

  it("recolhido mostra o resumo, sem Pensando", () => {
    const html = renderToStaticMarkup(<Activity steps={steps} thinking="" ms={4000} busy={false} startedAt={0} />);
    expect(html).toContain("Pensou por 4 s · leu 1 arquivo · 1 ação");
    expect(html).not.toContain("Pensando");
    expect(html).not.toMatch(/<details[^>]* open/);
  });

  it("em inglês mostra Pensando, o resumo, a duração e os rótulos em inglês", () => {
    const live = renderToStaticMarkup(
      <LanguageContext value="en">
        <Activity steps={steps} thinking="Let me check." ms={0} busy startedAt={0} />
      </LanguageContext>,
    );
    expect(live).toContain("Thinking…");
    expect(live).toContain("1.2 s");
    expect(live).not.toContain("Pensando");
    const done = renderToStaticMarkup(
      <LanguageContext value="en">
        <Activity steps={steps} thinking="" ms={4000} busy={false} startedAt={0} />
      </LanguageContext>,
    );
    expect(done).toContain("Thought for 4 s · read 1 file · 1 action");
    expect(done).not.toContain("Pensou");
  });
});
