import { describe, expect, it } from "vitest";
import { localizeChatStatus } from "./chat-status.ts";

const lesson = "Escrevendo a aula 03-filas. Isso leva de 30 segundos a 2 minutos.";
const course = "Montando o curso. Isso leva de 30 segundos a 2 minutos.";
const research = "Pesquisando. Isso leva de 1 a 4 minutos.";

describe("localizeChatStatus", () => {
  it("em português mantém os status canônicos e qualquer outro texto", () => {
    expect(localizeChatStatus(lesson, "pt")).toBe(lesson);
    expect(localizeChatStatus(course, "pt")).toBe(course);
    expect(localizeChatStatus(research, "pt")).toBe(research);
    expect(localizeChatStatus("Pensando.", "pt")).toBe("Pensando.");
  });

  it("em inglês traduz os status de aula, curso e pesquisa e preserva o id da aula", () => {
    expect(localizeChatStatus(lesson, "en")).toBe("Writing the lesson 03-filas. This takes 30 seconds to 2 minutes.");
    expect(localizeChatStatus(course, "en")).toBe("Building the course. This takes 30 seconds to 2 minutes.");
    expect(localizeChatStatus(research, "en")).toBe("Researching. This takes 1 to 4 minutes.");
    expect(localizeChatStatus("Pensando.", "en")).toBe("Pensando.");
    expect(localizeChatStatus("Writing the lesson 03-filas. This takes 30 seconds to 2 minutes.", "en")).toBe("Writing the lesson 03-filas. This takes 30 seconds to 2 minutes.");
  });
});
