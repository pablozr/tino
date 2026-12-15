import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ActionRows } from "./ActionRows.tsx";

describe("ActionRows", () => {
  it("vira link quando a ação tem destino e fica estática quando não tem", () => {
    const html = renderToStaticMarkup(
      <ActionRows
        actions={[
          { verb: "created", target: "lesson", label: "Aula 03b", detail: "03b-outbox.md", link: { screen: "lesson", courseId: "sd", lessonId: "03b-outbox" } },
          { verb: "changed", target: "session", label: "Sessão de terça" },
        ]}
      />,
    );
    expect(html).toContain('href="#/aula/sd/03b-outbox"');
    expect(html).toContain("Criou");
    expect(html).toContain("Alterou");
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it("leva o curso criado ao estudo", () => {
    const html = renderToStaticMarkup(<ActionRows actions={[{ verb: "created", target: "course", label: "Sistemas", link: { screen: "study", courseId: "sd" } }]} />);
    expect(html).toContain('href="#/estudo/sd"');
  });

  it("em inglês traduz o rótulo do grupo e os verbos", () => {
    const html = renderToStaticMarkup(
      <LanguageContext value="en">
        <ActionRows
          actions={[
            { verb: "saved", target: "saved", label: "Ownership em Rust" },
            { verb: "changed", target: "session", label: "Tuesday session" },
            { verb: "resolved", target: "saved", label: "Old item" },
            { verb: "discarded", target: "plan", label: "Draft" },
          ]}
        />
      </LanguageContext>,
    );
    expect(html).toContain('aria-label="Changes made"');
    for (const verb of ["Saved", "Changed", "Resolved", "Discarded"]) expect(html).toContain(`>${verb}</span>`);
    expect(html).not.toContain("Alterações feitas");
    expect(html).not.toContain(">Alterou</span>");
  });
});
