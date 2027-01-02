import { describe, expect, it } from "vitest";
import { routineSchema } from "../routine/routine.schema.ts";
import { suggestedSlack } from "../routine/routine.rules.ts";
import { courseIdSchema } from "../shared/id.schema.ts";
import { briefSample, directionFileSample, optionSample, sourceSample } from "./direction.test-data.ts";
import { currentDirection, directionCourseId, directionFileName, directionProblems, directionStrength, suggestedRoutineDays } from "./direction.rules.ts";
import { directionBriefSchema, directionFileSchema, directionNameSchema, directionResearchSchema, directionSourceSchema } from "./direction.schema.ts";

const TODAY = "2026-12-31";
const research = (over = {}) => ({ directions: directionFileSample().directions, ignore: [], changes: [], ...over });

describe("formato do rumo", () => {
  it("aceita o arquivo completo e recusa versão desconhecida", () => {
    expect(directionFileSchema.parse(directionFileSample())).toEqual(directionFileSample());
    expect(directionFileSchema.safeParse({ ...directionFileSample(), version: 2 }).success).toBe(false);
  });

  it("exige exatamente uma direção agora e ids diferentes", () => {
    const later = optionSample("a");
    const now = optionSample("b", { stance: "now" });
    expect(directionResearchSchema.safeParse(research({ directions: [later, now] })).success).toBe(true);
    for (const directions of [[later, optionSample("c")], [now, { ...later, stance: "now" }], [now, { ...later, id: "b" }], [now]]) {
      expect(directionResearchSchema.safeParse(research({ directions })).success).toBe(false);
    }
  });

  it("exige duas fontes https e teste de 7 a 14 dias", () => {
    const parse = (over: object) => directionResearchSchema.safeParse(research({ directions: [{ ...optionSample("a", { stance: "now" }), ...over }, optionSample("b")] })).success;
    expect(parse({ sources: [sourceSample(1)] })).toBe(false);
    expect(parse({ sources: [sourceSample(1), sourceSample(2, { url: "http://example.org/x" })] })).toBe(false);
    expect(parse({ experiment: { ...optionSample("a").experiment, days: 15 } })).toBe(false);
  });

  it("recusa escolha que não está no rumo", () => {
    const chosen = { directionId: "outra", at: "2026-12-31T10:00:00Z", courseId: "outra" };
    expect(directionFileSchema.safeParse(directionFileSample({ chosen })).success).toBe(false);
  });

  it("não deixa e-mail sair no resumo", () => {
    expect(directionBriefSchema.safeParse(briefSample()).success).toBe(true);
    for (const key of ["work", "goal", "weighs", "region", "clue"]) {
      expect(directionBriefSchema.safeParse({ ...briefSample(), [key]: "fale com ana@exemplo.com" }).success).toBe(false);
    }
  });
});

describe("problemas da pesquisa", () => {
  const withSources = (sources: ReturnType<typeof sourceSample>[]) => directionProblems(research({ directions: [optionSample("a", { stance: "now", sources }), optionSample("b")] }), TODAY);

  it("não aponta nada numa pesquisa boa", () => {
    expect(directionProblems(research(), TODAY)).toEqual([]);
  });

  it("recusa data futura, inclusive em mudanças", () => {
    expect(withSources([sourceSample(1, { publishedAt: "2027-01-01" }), sourceSample(2)])).toEqual([expect.stringContaining("futuro")]);
    expect(directionProblems(research({ changes: [{ ...sourceSample(3, { publishedAt: "2027-02-01" }), effect: "none" }] }), TODAY)).toEqual([expect.stringContaining("futuro")]);
  });

  it("recusa fonte que exige login, também em subdomínio e em ignorar", () => {
    for (const url of ["https://x.com/a/1", "https://mobile.twitter.com/a", "https://t.co/abc", "https://www.linkedin.com/posts/a"]) {
      expect(withSources([sourceSample(1, { url }), sourceSample(2)])).toEqual([expect.stringContaining("login")]);
      expect(directionProblems(research({ ignore: [{ title: "X", why: "y", url }] }), TODAY)).toEqual([expect.stringContaining("login")]);
    }
    expect(withSources([sourceSample(1, { url: "https://notx.com/a" }), sourceSample(2)])).toEqual([]);
  });

  it("recusa direção agora sem nenhum sinal", () => {
    expect(withSources([sourceSample(1, { signal: "context" }), sourceSample(2, { signal: "context" })])).toEqual([expect.stringContaining("sinal")]);
  });
});

describe("força da direção", () => {
  const strength = (...sources: ReturnType<typeof sourceSample>[]) => directionStrength(optionSample("a", { sources }), TODAY);

  it("conta tipos de sinal com origens diferentes", () => {
    const lasting = { signal: "lasting" as const, publishedAt: "2025-12-31" };
    expect(strength(sourceSample(1), sourceSample(2, { signal: "demand" }), sourceSample(3, lasting))).toBe("strong");
    expect(strength(sourceSample(1), sourceSample(2, { signal: "demand" }))).toBe("trial");
    expect(strength(sourceSample(1), sourceSample(2))).toBe("weak_trial");
    expect(strength(sourceSample(1, { signal: "context" }), sourceSample(2, { signal: "context" }))).toBe("watch");
  });

  it("a mesma origem conta uma vez, e a ordem das fontes não muda o resultado", () => {
    expect(strength(sourceSample(1, { origin: "Pesquisa A" }), sourceSample(2, { origin: " pesquisa a", signal: "demand" }))).toBe("weak_trial");
    const a = sourceSample(1, { origin: "A" });
    const both = [sourceSample(2, { origin: "A", signal: "demand" }), a, sourceSample(3, { origin: "B" })];
    expect(strength(...both)).toBe("trial");
    expect(strength(...both.reverse())).toBe("trial");
  });

  it("o que dura só conta com fonte publicada há pelo menos doze meses", () => {
    for (const publishedAt of ["2026-01-01", null]) expect(strength(sourceSample(1, { signal: "lasting", publishedAt }), sourceSample(2))).toBe("weak_trial");
  });
});

describe("rumo vigente e nomes", () => {
  it("vale o mais recente com escolha", () => {
    const chosen = { directionId: "dados", at: "2026-12-31T10:00:00Z", courseId: "dados" };
    const old = { ...directionFileSample({ chosen }), name: "2026-11-01-a" };
    const fresh = { ...directionFileSample(), name: "2026-12-31-b" };
    expect(currentDirection([old, fresh])).toBe(old);
    expect(currentDirection([fresh])).toBeNull();
    const switched = { ...fresh, chosen: { ...chosen, at: "2027-01-02T10:00:00Z" } };
    expect(currentDirection([switched, old])).toBe(switched);
  });

  it("dá nome ao arquivo pela direção agora e id estável ao curso", () => {
    expect(directionFileName(directionFileSample())).toBe("2026-12-31-direcao-avaliar-agentes");
    expect(directionNameSchema.safeParse(directionFileName(directionFileSample())).success).toBe(true);
    const id = directionCourseId(directionFileSample(), "dados");
    expect(id).toBe("dados-20261231120000000");
    expect(courseIdSchema.safeParse(id).success).toBe(true);
    expect(directionCourseId(directionFileSample({ researchedAt: "2026-12-31T18:00:00.000Z" }), "dados")).not.toBe(id);
  });
});

describe("endereço de fonte", () => {
  const accepts = (url: string) => directionSourceSchema.safeParse({ ...sourceSample(1), url }).success;
  it.each(["https://example.org/a", "https://blog.example.com.br/p?q=1", "https://medium.com/@ana/texto", "https://ação.example.org/a"])("aceita %s", (url) => expect(accepts(url)).toBe(true));
  it.each([
    "http://example.org/a",
    "https://ana:segredo@example.org/a",
    "https://ana@example.org/a",
    "https://localhost/a",
    "https://app.localhost./a",
    "https://intranet/a",
    "https://nas.local/a",
    "https://wiki.internal/a",
    "https://192.168.0.1/a",
    "https://127.1/a",
    "https://2130706433/a",
    "https://[::1]/a",
    "https://0x7f.1/a",
    "https:\\\\ana@example.org/a",
  ])("recusa %s", (url) => expect(accepts(url)).toBe(false));
});

describe("dias sugeridos para a rotina", () => {
  it("cabem no formato da rotina e não passam do tempo informado", () => {
    expect(suggestedRoutineDays(60)).toEqual([expect.objectContaining({ weekday: 2, minutes: 30 }), expect.objectContaining({ weekday: 4, minutes: 30 })]);
    for (let minutes = 20; minutes <= 600; minutes += 5) {
      const days = suggestedRoutineDays(minutes);
      expect(routineSchema.safeParse({ version: 1, days, slack: suggestedSlack(days.length), closedWeek: null }).success).toBe(true);
      expect(days.reduce((sum, day) => sum + day.minutes, 0)).toBeLessThanOrEqual(minutes);
    }
  });
});
