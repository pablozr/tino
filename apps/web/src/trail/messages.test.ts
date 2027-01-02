import { describe, expect, it } from "vitest";
import { trailMessages } from "./messages.ts";

// O mesmo caminho mostra "1 aula depende dela" na base fraca: esta nota não pode negar a ligação entre as aulas.
describe("nota do conceito que saiu do caminho", () => {
  it.each([["pt", /não liga/], ["en", /does not link/]] as const)("não nega que as aulas se ligam (%s)", (language, denial) => {
    const note = trailMessages[language].unlinked("Filas", "Mensageria");
    expect(note).not.toMatch(denial);
    expect(note).toContain("Filas");
    expect(note).toContain("Mensageria");
  });
});
