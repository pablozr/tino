import { createHash } from "node:crypto";
import { courseIdSchema, lessonIdSchema } from "@tino/core";
import type { Issue, Lesson } from "@tino/core";
import { z } from "zod";
import { checkLesson } from "../agents/author/persist.ts";
import { segmentsOf, setAt } from "../structured/field-patch.ts";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

/** Ids ligam a aula à agenda de revisão e aos erros do aluno; `kind` decide como a resposta é corrigida. */
const FIXED_KEYS = new Set(["id", "kind"]);

/** Os campos que a correção pode tocar, por caminho (`cards[1].rubric.explanation`): textos e números de opção. */
function editableFields({ title, summary, objective, explanation, steps, example, exercise, check, cards }: Lesson): Map<string, string | number> {
  const fields = new Map<string, string | number>();
  const visit = (value: unknown, path: string) => {
    if (typeof value === "string" || typeof value === "number") fields.set(path, value);
    else if (Array.isArray(value)) for (const [i, item] of value.entries()) visit(item, `${path}[${i}]`);
    else if (typeof value === "object" && value !== null) {
      for (const [key, item] of Object.entries(value)) if (!FIXED_KEYS.has(key)) visit(item, path ? `${path}.${key}` : key);
    }
  };
  visit({ title, summary, objective, explanation, steps, example, exercise, check, cards }, "");
  return fields;
}

const fieldsWhere = (fields: Map<string, string | number>, test: (text: string) => boolean) =>
  [...fields].flatMap(([path, value]) => (typeof value === "string" && test(value) ? [path] : []));

/** Números com dois algarismos ou mais, com o % quando houver: "90,25", "87%". */
const numbersIn = (text: string): string[] => text.match(/\d[\d.,]*\d%?/g) ?? [];

/** Onde o erro pode continuar: o trecho antigo inteiro, ou um número que a troca tirou, com o texto em volta para citar. */
function repeatedIn(fields: Map<string, string | number>, { before, after }: { before: string; after: string }): string[] {
  const kept = numbersIn(after);
  const wanted = [before, ...numbersIn(before).filter((number) => !kept.includes(number))];
  return [...fields].flatMap(([path, value]) => {
    if (typeof value !== "string") return [];
    const numbers = numbersIn(value);
    const found = wanted.find((text) => (text === before ? value.includes(text) : numbers.includes(text)));
    if (found === undefined) return [];
    const at = value.indexOf(found);
    return [`${path}: ${JSON.stringify(value.slice(Math.max(0, at - 80), at + found.length + 80))}`];
  });
}

const editSchema = z.object({
  field: z.string().min(1).describe("Caminho do campo, com índices a partir de 0: explanation, example, steps[0].text, steps[0].check.why, exercise.rubric.criteria[1], cards[2].variant.rubric.explanation."),
  before: z.string().min(1).describe("Trecho atual, literal. Precisa aparecer uma única vez no campo."),
  after: z.string().min(1).describe("Trecho novo."),
});

export const fixLessonTool = defineTool({
  name: "fix_lesson",
  description:
    "Corrige um erro confirmado em uma aula escrita, trocando só os trechos citados. Chame primeiro com accepted false: nada é gravado, a troca é validada e a resposta aponta onde mais o trecho ou o número antigo aparece, gabaritos inclusive. Mostre antes e depois ao aluno e espere a resposta: só depois do aceite, numa mensagem seguinte dele, chame com accepted true e os mesmos trechos; ou tudo é gravado, ou nada. Sem essa prévia, ou se a aula mudou desde ela, a gravação é recusada. Ids não mudam. Para mudar a opção certa de um passo, troque os textos das opções. Para desfazer, faça o mesmo com before e after invertidos, prévia primeiro.",
  shape: { courseId: courseIdSchema, lessonId: lessonIdSchema, edits: z.array(editSchema).min(1).max(12), accepted: z.boolean().describe("true só se o aluno já viu estes trechos e aceitou a troca.") },
  readOnly: false,
  async run({ courseId, lessonId, edits, accepted }, ctx) {
    return ctx.serialize(async () => {
      // Relido dentro da fila: se o arquivo mudou à mão desde a leitura do modelo, o trecho citado não bate e nada é gravado.
      const read = await ctx.vault.readLesson({ courseId, lessonId });
      if (!read.ok) return toolError("not_found", "A aula não existe ou o arquivo não pôde ser lido. Nada foi alterado.", [{ message: read.error.message }]);

      const draft = structuredClone(read.value);
      const problems: Issue[] = [];
      for (const [i, { field, before, after }] of edits.entries()) {
        const fields = editableFields(draft);
        const current = fields.get(field);
        if (current === undefined) {
          problems.push({ path: `edits[${i}].field`, message: `"${field}" não existe nesta aula ou não pode ser corrigido` });
        } else if (before === after) {
          problems.push({ path: `edits[${i}].after`, message: "igual a before" });
        } else if (typeof current === "number") {
          if (before !== String(current) || !/^\d+$/.test(after)) problems.push({ path: `edits[${i}]`, message: `${field} é um número: mande o valor inteiro atual em before e o novo em after` });
          else setAt(draft, segmentsOf(field), Number(after));
        } else {
          const pieces = current.split(before);
          if (pieces.length === 2) setAt(draft, segmentsOf(field), pieces.join(after));
          else if (pieces.length > 2) problems.push({ path: `edits[${i}].before`, message: `o trecho aparece ${pieces.length - 1} vezes em ${field}; cite um trecho maior` });
          else {
            const elsewhere = fieldsWhere(fields, (text) => text.includes(before));
            problems.push({ path: `edits[${i}].before`, message: `o trecho não está em ${field}${elsewhere.length > 0 ? `; está em ${elsewhere.join(", ")}` : ""}` });
          }
        }
      }
      if (problems.length > 0) return toolError("invalid_input", "Nada foi alterado. Releia a aula com read_lesson e corrija os itens abaixo.", problems);

      const checked = checkLesson(draft);
      if (!checked.ok) return toolError("invalid_input", "Nada foi alterado: com essa troca a aula fica inválida. Corrija os itens abaixo.", checked.error);

      const fields = editableFields(checked.value);
      const leftover = new Set(edits.flatMap((edit) => (typeof fields.get(edit.field) === "string" ? repeatedIn(fields, edit) : [])));
      const repeats = leftover.size > 0 ? [`O trecho ou o número antigo ainda aparece em:\n${[...leftover].join("\n")}\nConfira um a um; se for o mesmo erro, a correção precisa incluir esse trecho também.`] : [];
      // A chave é a versão lida mais o resultado: outra troca ou aula alterada depois da prévia não bate.
      const key = createHash("sha256").update(JSON.stringify([courseId, read.value, checked.value])).digest("hex");
      const previews = ctx.lessonPreviews;
      const shownAt = previews?.shown.get(key);
      if (!accepted) {
        // Fica a primeira vez: repetir a prévia na mensagem do aceite não apaga o que o aluno já viu.
        if (previews && shownAt === undefined) previews.shown.set(key, previews.turn);
        return toolOk(["Nada foi gravado ainda. A troca é válida.", ...repeats].join("\n"));
      }
      if (!previews) return toolError("precondition_failed", "Nada foi gravado. Este acesso não tem conversa com o aluno e não pode gravar correções; peça para ele corrigir pelo chat do Tino.");
      if (shownAt === undefined) return toolError("precondition_failed", "Nada foi gravado: não há prévia destes trechos para a versão atual da aula. Chame com accepted false, mostre antes e depois ao aluno e espere a resposta.");
      if (shownAt >= previews.turn) return toolError("precondition_failed", "Nada foi gravado: o aluno ainda não viu esta prévia. Mostre antes e depois, pergunte se pode gravar e encerre a resposta; chame com accepted true só depois que ele aceitar.");

      await ctx.vault.writeLesson(courseId, checked.value);
      previews.shown.delete(key);
      ctx.index.markDirty();
      ctx.emit({ type: "action", action: { verb: "changed", target: "lesson", label: checked.value.title, link: { screen: "lesson", courseId, lessonId } } });

      const lines = [`Aula cursos/${courseId}/${lessonId}.md corrigida: ${edits.length} trecho(s).`, ...repeats];
      if (edits.some(({ field }) => field.includes("rubric."))) lines.push("O gabarito mudou. Notas já dadas e datas de revisão ficam como estão; as próximas respostas usam o gabarito novo. Diga isso ao aluno.");
      return toolOk(lines.join("\n"));
    });
  },
});
