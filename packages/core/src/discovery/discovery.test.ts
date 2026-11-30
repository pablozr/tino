import { describe, expect, it } from "vitest";
import { discoveryNameSchema, discoverySchema } from "./discovery.schema.ts";
import { formatDiscoveryMarkdown, parseDiscoveryMarkdown } from "./discovery.format.ts";
import { discoveryFileName, slugify } from "./discovery.rules.ts";
import type { DiscoveryEntry } from "./discovery.types.ts";

const source = (n: number) => ({
  title: `Fonte ${n}`,
  url: `https://www.anthropic.com/engineering/fonte-${n}`,
  kind: "anchor" as const,
  note: "Explica a técnica.",
});

const proposal = (n: number) => ({
  title: `Proposta ${n}`,
  why: "Porque o aluno sente falta de avaliação.",
  whatYouWillLearn: ["Um", "Dois", "Três"],
  level: "intermediário" as const,
  sources: [source(1), source(2)],
});

const entry: DiscoveryEntry = {
  date: "2026-11-30",
  topic: "Avaliação de agentes",
  brief: "Sinto que estou ficando para trás em avaliação de agentes.",
  proposals: [proposal(1), proposal(2)],
};

describe("slugify", () => {
  it("remove acentos e pontuação", () => {
    expect(slugify("Avaliação de Agentes!")).toBe("avaliacao-de-agentes");
  });

  it("cai em descoberta quando não sobra nada", () => {
    expect(slugify("!!!")).toBe("descoberta");
    expect(slugify("")).toBe("descoberta");
  });

  it("corta em 60 caracteres sem hífen no fim", () => {
    const slug = slugify("a".repeat(59) + " bbb");
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("discoveryFileName", () => {
  it("junta a data e o slug", () => {
    expect(discoveryFileName(entry)).toBe("2026-11-30-avaliacao-de-agentes");
  });
});

describe("discoverySchema", () => {
  const base = { topic: entry.topic, proposals: entry.proposals };

  it("aceita de 2 a 3 propostas", () => {
    expect(discoverySchema.safeParse(base).success).toBe(true);
    expect(discoverySchema.safeParse({ ...base, proposals: [proposal(1), proposal(2), proposal(3)] }).success).toBe(true);
  });

  it("recusa 1 e 4 propostas", () => {
    expect(discoverySchema.safeParse({ ...base, proposals: [proposal(1)] }).success).toBe(false);
    const four = [proposal(1), proposal(2), proposal(3), proposal(4)];
    expect(discoverySchema.safeParse({ ...base, proposals: four }).success).toBe(false);
  });

  it("recusa proposta com 1 fonte", () => {
    const one = { ...proposal(1), sources: [source(1)] };
    expect(discoverySchema.safeParse({ ...base, proposals: [one, proposal(2)] }).success).toBe(false);
  });

  it("recusa URL http", () => {
    const http = { ...proposal(1), sources: [{ ...source(1), url: "http://example.com/a" }, source(2)] };
    expect(discoverySchema.safeParse({ ...base, proposals: [http, proposal(2)] }).success).toBe(false);
  });
});

describe("markdown da descoberta", () => {
  it("faz ida e volta sem perda", () => {
    const parsed = parseDiscoveryMarkdown(formatDiscoveryMarkdown(entry));
    expect(parsed).toEqual({ ok: true, value: entry });
  });

  it("mostra propostas e fontes no corpo", () => {
    const md = formatDiscoveryMarkdown(entry);
    expect(md).toContain("## 1. Proposta 1");
    expect(md).toContain("- [Fonte 1](https://www.anthropic.com/engineering/fonte-1) (anchor): Explica a técnica.");
  });

  it("recusa metadados inválidos com um problema legível", () => {
    const parsed = parseDiscoveryMarkdown("---\ntopic: x\n---\n");
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error.message).toContain("Campo");
  });
});

describe("discoveryNameSchema", () => {
  it("aceita o nome gerado e recusa caminho", () => {
    expect(discoveryNameSchema.safeParse(discoveryFileName({ date: "2026-11-30", topic: "Avaliação de agentes" })).success).toBe(true);
    expect(discoveryNameSchema.safeParse("../2026-11-30-x").success).toBe(false);
  });
});
