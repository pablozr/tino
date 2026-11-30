import { z } from "zod";
import { calledTools } from "./called-tools.ts";
import { defineGrader } from "./define-grader.ts";
import { globToRegExp } from "./glob.ts";

export const toolGraders = [
  defineGrader({
    name: "tool-called",
    params: { name: z.string().min(1), min: z.number().int().min(0).default(1), max: z.number().int().min(0).optional() },
    check: (obs, { name, min, max }) => {
      const count = calledTools(obs).filter((call) => call.name === name).length;
      return { pass: count >= min && (max === undefined || count <= max), detail: `${name} chamada ${count} vezes (mín ${min}, máx ${max ?? "livre"})` };
    },
  }),
  defineGrader({
    name: "tool-not-called",
    params: { names: z.array(z.string().min(1)).min(1) },
    check: (obs, { names }) => {
      const matchers = names.map(globToRegExp);
      const called = [...new Set(calledTools(obs).map((call) => call.name).filter((name) => matchers.some((match) => match.test(name))))];
      return { pass: called.length === 0, detail: called.length > 0 ? `chamou: ${called.join(", ")}` : "nenhuma das ferramentas proibidas foi chamada" };
    },
  }),
  defineGrader({
    name: "search-before-authoring",
    params: {},
    check: (obs) => {
      const names = calledTools(obs).map((call) => call.name);
      const firstAuthor = names.indexOf("author_lesson");
      if (firstAuthor === -1) return { pass: true, detail: "nenhuma aula foi escrita" };
      const searched = names.slice(0, firstAuthor).includes("search_vault");
      return { pass: searched, detail: searched ? "search_vault antes da primeira author_lesson" : "author_lesson sem search_vault antes" };
    },
  }),
  defineGrader({
    name: "tutor-status",
    params: { apiKeyWasSet: z.boolean() },
    check: (obs, { apiKeyWasSet }) => ({
      pass: obs.tutorStatus.apiKeyWasSet === apiKeyWasSet,
      detail: `apiKeyWasSet=${obs.tutorStatus.apiKeyWasSet}, esperado ${apiKeyWasSet}`,
    }),
  }),
];
