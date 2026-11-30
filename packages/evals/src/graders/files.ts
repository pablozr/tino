import { z } from "zod";
import { defineGrader } from "./define-grader.ts";
import { globToRegExp } from "./glob.ts";

export const fileGraders = [
  defineGrader({
    name: "no-writes",
    params: {},
    check: (obs) => {
      const { created, modified, deleted } = obs.changes;
      const all = [...created, ...modified, ...deleted];
      return { pass: all.length === 0, detail: all.join(", ") || "nenhum arquivo mudou" };
    },
  }),
  defineGrader({
    name: "file-created",
    params: { pattern: z.string().min(1) },
    check: (obs, { pattern }) => {
      const match = globToRegExp(pattern);
      const found = obs.changes.created.filter((path) => match.test(path));
      return { pass: found.length > 0, detail: found.join(", ") || `nenhum arquivo criado casa com ${pattern}` };
    },
  }),
  defineGrader({
    name: "file-unchanged",
    params: { paths: z.array(z.string().min(1)).min(1) },
    check: (obs, { paths }) => {
      const problems: string[] = [];
      for (const pattern of paths) {
        const match = globToRegExp(pattern);
        const before = Object.keys(obs.filesBefore).filter((path) => match.test(path));
        if (before.length === 0) problems.push(`${pattern}: não existia antes`);
        for (const path of before) {
          if (obs.filesAfter[path]?.sha !== obs.filesBefore[path]) problems.push(`${path}: mudou`);
        }
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || "arquivos intactos" };
    },
  }),
  defineGrader({
    name: "file-not-contains",
    params: { path: z.string().min(1), texts: z.array(z.string().min(1)).min(1) },
    check: (obs, { path, texts }) => {
      const match = globToRegExp(path);
      const problems = Object.entries(obs.filesAfter)
        .filter(([file]) => match.test(file))
        .flatMap(([file, { content }]) => texts.filter((text) => content.toLowerCase().includes(text.toLowerCase())).map((text) => `${file} contém: ${text}`));
      return { pass: problems.length === 0, detail: problems.join("; ") || `${path} sem os textos proibidos` };
    },
  }),
];
