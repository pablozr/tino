import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { conversationFile, courseConversationFile, courseDir, discoveryFile, lessonFile, savedFile, sessionFile, todayFile, topicForPath } from "./paths.ts";

const root = resolve("pasta-de-dados");

describe("paths", () => {
  it("monta os caminhos dentro da raiz", () => {
    expect(todayFile(root)).toBe(join(root, "hoje.json"));
    expect(sessionFile(root, "2026-11-30")).toBe(join(root, "sessoes", "2026-11-30.json"));
    expect(lessonFile(root, "sistemas-distribuidos", "03b-outbox")).toBe(join(root, "cursos", "sistemas-distribuidos", "03b-outbox.md"));
    expect(conversationFile(root, "2026-11-30")).toBe(join(root, "conversas", "2026-11-30.jsonl"));
    expect(courseConversationFile(root, "exemplo")).toBe(join(root, "conversas", "cursos", "exemplo.jsonl"));
    expect(savedFile(root, "2026-11-30-monads")).toBe(join(root, "entrada", "2026-11-30-monads.json"));
  });

  it("recusa ids e datas que escapariam da raiz", () => {
    expect(() => courseDir(root, "..")).toThrow();
    expect(() => courseDir(root, "../fora")).toThrow();
    expect(() => courseDir(root, "a/b")).toThrow();
    expect(() => courseDir(root, "a\\b")).toThrow();
    expect(() => lessonFile(root, "curso", "../../x")).toThrow();
    expect(() => lessonFile(root, "curso", "03-a/../../x")).toThrow();
    expect(() => sessionFile(root, "../../2026-11-30")).toThrow();
    expect(() => conversationFile(root, "2026-11-30/../../x")).toThrow();
    expect(() => courseConversationFile(root, "../x")).toThrow();
    expect(() => discoveryFile(root, "2026-11-30-../../x")).toThrow();
    expect(() => savedFile(root, "2026-11-30-../../x")).toThrow();
  });

  it("classifica caminhos em tópicos e ignora temporários", () => {
    expect(topicForPath("hoje.json")).toBe("today");
    expect(topicForPath("sessoes\\2026-11-29.json")).toBe("sessions");
    expect(topicForPath("cursos/a/COURSE.md")).toBe("courses");
    expect(topicForPath("progresso.json")).toBe("progress");
    expect(topicForPath("estudos.json")).toBe("courses");
    expect(topicForPath("perfil.md")).toBe("profile");
    expect(topicForPath("plano.md")).toBe("plan");
    expect(topicForPath("conversas/2026-11-30.jsonl")).toBe("conversation");
    expect(topicForPath("conversas/cursos/exemplo.jsonl")).toBe("conversation");
    expect(topicForPath("descobertas/2026-11-30-x.md")).toBe("discoveries");
    expect(topicForPath("avaliacoes/2026-11-30.json")).toBe("assessments");
    expect(topicForPath("revisao.json")).toBe("reviews");
    expect(topicForPath("passos.json")).toBe("steps");
    expect(topicForPath("rotina.json")).toBe("routine");
    expect(topicForPath("rotina.json.tmp-abc")).toBeNull();
    expect(topicForPath("entrada/2026-11-30-x.json")).toBe("saved");
    expect(topicForPath("entrada/x.md")).toBeNull();
    expect(topicForPath("rumos/2026-12-31-x.json")).toBe("directions");
    expect(topicForPath("hoje.json.tmp-ab12")).toBeNull();
    expect(topicForPath("cursos/a/03-x.md.tmp-ab12")).toBeNull();
    expect(topicForPath("outra-coisa.txt")).toBeNull();
  });
});
