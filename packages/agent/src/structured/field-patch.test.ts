import { describe, expect, it } from "vitest";
import { issuesFromZod } from "@tino/core";
import { lessonDraftSchema } from "../agents/author/author-schemas.ts";
import { sampleDraft } from "../testing/tool-test-data.ts";
import { applyPatch, patchFields, patchSchema } from "./field-patch.ts";

const draft = sampleDraft();
const at = (...paths: string[]) => patchFields(lessonDraftSchema, draft, paths.map((path) => ({ path, message: "ruim" })));

describe("patchFields", () => {
  it("resolve campos, índices e campo opcional ausente no schema da aula", () => {
    expect(at("steps[0].check.options", "cards[0].variant.options", "prerequisites")?.map(({ path }) => path).toSorted()).toEqual(["cards[0].variant.options", "prerequisites", "steps[0].check.options"]);
    const { explanation: _explanation, ...rubric } = draft.exercise.rubric;
    const incomplete = { ...draft, exercise: { ...draft.exercise, rubric } };
    const issues = issuesFromZod(lessonDraftSchema.safeParse(incomplete).error!);
    const fields = patchFields(lessonDraftSchema, incomplete, issues)!;
    expect(fields.map(({ path }) => path)).toEqual(["exercise.rubric.explanation"]);
    expect(applyPatch(incomplete, fields, { campo_1: draft.exercise.rubric.explanation })).toEqual(draft);
  });

  it.each(["steps[9].check.options", "steps.0.check", "sources.0", "texto", "title.length", "cards[0].kind", "__proto__", "constructor", "cards[0].variant.nada", ""])("recusa o caminho %j", (path) => {
    expect(at(path)).toBeNull();
    expect(at("summary", path)).toBeNull();
  });

  it("recusa problema sem caminho", () => {
    expect(patchFields(lessonDraftSchema, draft, [{ message: "ruim" }])).toBeNull();
  });

  it("junta os problemas do mesmo campo e dos campos dentro dele", () => {
    const fields = at("steps[0].check.options[1].text", "steps[0].check", "steps[0].check")!;
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ path: "steps[0].check", messages: ["steps[0].check: ruim", "steps[0].check: ruim", "steps[0].check.options[1].text: ruim"] });
  });
});

describe("applyPatch", () => {
  it("muda só os campos apontados e não toca no rascunho recebido", () => {
    const before = structuredClone(draft);
    const fields = at("title", "steps[0].check.options")!;
    const options = draft.steps[0]!.check.options.map((option) => ({ ...option, text: `${option.text}!` }));
    const values = Object.fromEntries(fields.map(({ key, path }) => [key, path === "title" ? "Novo" : options]));
    expect(patchSchema(fields).safeParse(values).success).toBe(true);
    const [first, ...steps] = draft.steps;
    expect(applyPatch(draft, fields, values)).toEqual({ ...draft, title: "Novo", steps: [{ ...first!, check: { ...first!.check, options } }, ...steps] });
    expect(draft).toEqual(before);
  });
});
