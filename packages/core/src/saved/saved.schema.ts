import { z } from "zod";
import { courseIdSchema, isoDateTimeSchema } from "../shared/id.schema.ts";

/** Nome do arquivo em `entrada/`, sem `.json`: `AAAA-MM-DD-<slug>`. */
export const savedIdSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/);

export const savedKindSchema = z.enum(["link", "note"]);

export const savedUrlSchema = z.url({ protocol: /^https?$/ }).max(2000);

export const savedTitleSchema = z.string().trim().min(1).max(300);

export const savedStatusSchema = z.enum(["open", "lesson", "course", "discarded"]);

/** Destino de um guardado resolvido: `cursos/<curso>/COURSE.md` ou `cursos/<curso>/<aula>.md`. */
export const savedRefSchema = z.string().regex(/^cursos\/[a-z0-9]+(-[a-z0-9]+)*\/(COURSE|\d{2}[a-z]?-[a-z0-9-]+)\.md$/);

export const savedItemSchema = z
  .object({
    id: savedIdSchema,
    kind: savedKindSchema,
    url: savedUrlSchema.nullable(),
    title: savedTitleSchema,
    savedAt: isoDateTimeSchema,
    courseId: courseIdSchema.nullable(),
    status: savedStatusSchema,
    resolvedAt: isoDateTimeSchema.nullable(),
    ref: savedRefSchema.nullable(),
  })
  .superRefine((item, ctx) => {
    const problem = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if ((item.kind === "link") !== (item.url !== null)) problem("url", "só link tem url");
    if (item.status === "open" || item.status === "discarded") {
      if (item.ref !== null) problem("ref", "guardado aberto ou descartado não tem ref");
    } else if (item.ref === null) {
      problem("ref", "guardado resolvido em aula ou curso precisa de ref");
    } else if (item.ref.endsWith("/COURSE.md") !== (item.status === "course")) {
      problem("ref", item.status === "course" ? "ref de curso deve terminar em /COURSE.md" : "ref de aula não pode ser COURSE.md");
    }
    if ((item.status === "open") !== (item.resolvedAt === null)) problem("resolvedAt", "só guardado aberto tem resolvedAt nulo");
  });

export const savedUpdateSchema = z.object({
  title: savedTitleSchema.optional(),
  courseId: courseIdSchema.nullable().optional(),
  status: z.enum(["lesson", "course", "discarded"]).optional(),
  ref: savedRefSchema.optional(),
});
