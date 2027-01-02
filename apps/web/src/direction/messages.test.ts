import { describe, expect, it } from "vitest";
import { directionMessages } from "./messages.ts";

// O cartão já mostra "Teste de N dias", com N de 7 a 14: a força da direção não pode anunciar outro prazo.
describe("força da direção", () => {
  it.each(["pt", "en"] as const)("não promete um prazo próprio (%s)", (language) => {
    for (const label of Object.values(directionMessages[language].strength)) expect(label).not.toMatch(/semana|week/i);
  });
});
