import { isAbsolute, relative, resolve, sep } from "node:path";
import { courseIdSchema, directionNameSchema, discoveryNameSchema, isoDateSchema, lessonIdSchema, savedIdSchema } from "@tino/core";
import type { VaultTopic } from "@tino/core";

export const TEMP_MARK = ".tmp-";

export const SET_ASIDE_NAME = /^([^/\\]+)\.invalid-.*\.(json|md)$/;

/** Cópia guardada de um arquivo ilegível: não é conteúdo, então listagens e vigia a ignoram. */
export function isSetAside(path: string): boolean {
  return SET_ASIDE_NAME.test(path.split(/[\\/]/).at(-1) ?? "");
}

function checked(kind: string, ok: boolean, value: string): void {
  if (!ok) throw new Error(`${kind} inválido: "${value}".`);
}

// Última barreira contra path traversal: o caminho final precisa ficar dentro de root.
function inside(root: string, ...parts: string[]): string {
  const base = resolve(root);
  const full = resolve(base, ...parts);
  const rel = relative(base, full);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) throw new Error(`Caminho fora da pasta de dados: "${parts.join("/")}".`);
  return full;
}

export function todayFile(root: string): string {
  return inside(root, "hoje.json");
}

export function sessionFile(root: string, date: string): string {
  checked("data", isoDateSchema.safeParse(date).success, date);
  return inside(root, "sessoes", `${date}.json`);
}

export function sessionsDir(root: string): string {
  return inside(root, "sessoes");
}

export function coursesDir(root: string): string {
  return inside(root, "cursos");
}

export function courseDir(root: string, courseId: string): string {
  checked("id de curso", courseIdSchema.safeParse(courseId).success, courseId);
  return inside(root, "cursos", courseId);
}

export function courseFile(root: string, courseId: string): string {
  return inside(courseDir(root, courseId), "COURSE.md");
}

export function lessonFile(root: string, courseId: string, lessonId: string): string {
  checked("id de aula", lessonIdSchema.safeParse(lessonId).success, lessonId);
  return inside(courseDir(root, courseId), `${lessonId}.md`);
}

export function progressFile(root: string): string {
  return inside(root, "progresso.json");
}

export function stepAnswersFile(root: string): string {
  return inside(root, "passos.json");
}

export function studiesFile(root: string): string {
  return inside(root, "estudos.json");
}

export function routineFile(root: string): string {
  return inside(root, "rotina.json");
}

export function reviewFile(root: string): string {
  return inside(root, "revisao.json");
}

export function assessmentsDir(root: string): string {
  return inside(root, "avaliacoes");
}

export function assessmentFile(root: string, date: string): string {
  checked("data", isoDateSchema.safeParse(date).success, date);
  return inside(root, "avaliacoes", `${date}.json`);
}

export function profileFile(root: string): string {
  return inside(root, "perfil.md");
}

export function planFile(root: string): string {
  return inside(root, "plano.md");
}

export function discoveriesDir(root: string): string {
  return inside(root, "descobertas");
}

export function discoveryFile(root: string, name: string): string {
  checked("nome de descoberta", discoveryNameSchema.safeParse(name).success, name);
  return inside(root, "descobertas", `${name}.md`);
}

export function directionsDir(root: string): string {
  return inside(root, "rumos");
}

export function directionFile(root: string, name: string): string {
  checked("nome de rumo", directionNameSchema.safeParse(name).success, name);
  return inside(root, "rumos", `${name}.json`);
}

export function savedDir(root: string): string {
  return inside(root, "entrada");
}

export function savedFile(root: string, id: string): string {
  checked("id de guardado", savedIdSchema.safeParse(id).success, id);
  return inside(root, "entrada", `${id}.json`);
}

export function conversationsDir(root: string): string {
  return inside(root, "conversas");
}

export function conversationFile(root: string, date: string): string {
  checked("data", isoDateSchema.safeParse(date).success, date);
  return inside(root, "conversas", `${date}.jsonl`);
}

export function courseConversationFile(root: string, courseId: string): string {
  checked("id de curso", courseIdSchema.safeParse(courseId).success, courseId);
  return inside(root, "conversas", "cursos", `${courseId}.jsonl`);
}

/** Caminho relativo à raiz, com "/" em qualquer sistema. */
export function relativeToRoot(root: string, file: string): string {
  return relative(resolve(root), file).split(sep).join("/");
}

export function topicForPath(rel: string): VaultTopic | null {
  const normalized = rel.split("\\").join("/");
  if (normalized.includes(TEMP_MARK) || isSetAside(normalized)) return null;
  const [first = "", ...rest] = normalized.split("/");
  if (rest.length === 0) {
    if (first === "hoje.json") return "today";
    if (first === "progresso.json") return "progress";
    if (first === "passos.json") return "steps";
    if (first === "estudos.json") return "courses";
    if (first === "revisao.json") return "reviews";
    if (first === "rotina.json") return "routine";
    if (first === "perfil.md") return "profile";
    if (first === "plano.md") return "plan";
    return null;
  }
  if (first === "sessoes" && normalized.endsWith(".json")) return "sessions";
  if (first === "avaliacoes" && normalized.endsWith(".json")) return "assessments";
  if (first === "cursos") return "courses";
  if (first === "descobertas" && normalized.endsWith(".md")) return "discoveries";
  if (first === "rumos" && normalized.endsWith(".json")) return "directions";
  if (first === "entrada" && normalized.endsWith(".json")) return "saved";
  if (first === "conversas" && normalized.endsWith(".jsonl")) return "conversation";
  return null;
}
