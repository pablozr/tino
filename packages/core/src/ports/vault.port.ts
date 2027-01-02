import type { z } from "zod";
import type { Assessment } from "../assessment/assessment.types.ts";
import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { DiscoveryEntry } from "../discovery/discovery.types.ts";
import type { DirectionFile, DirectionRecord } from "../direction/direction.types.ts";
import type { Course, CourseSummary } from "../course/course.types.ts";
import type { Studies } from "../course/studies.types.ts";
import type { Lesson, LessonRef } from "../lesson/lesson.types.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import type { Plan, Profile } from "../profile/profile.types.ts";
import type { Progress } from "../progress/progress.types.ts";
import type { ReviewState } from "../review/review.types.ts";
import type { Routine } from "../routine/routine.types.ts";
import type { SavedDraft, SavedItem } from "../saved/saved.types.ts";
import type { Result } from "../shared/result.types.ts";
import type { TodaySession } from "../session/session.types.ts";
import type { vaultIssueSchema, vaultTopicSchema } from "./vault.schema.ts";

export type VaultTopic = z.infer<typeof vaultTopicSchema>;

export type VaultIssue = z.infer<typeof vaultIssueSchema>;

export type VaultDocumentKind = "course" | "lesson" | "today" | "session" | "progress" | "profile" | "plan" | "discovery" | "assessment" | "review";

export type VaultManifestEntry = {
  /** Relativo à raiz, com "/". */
  path: string;
  kind: VaultDocumentKind;
  courseId: string | null;
  lessonId: string | null;
  date: string | null;
  mtimeMs: number;
  size: number;
  sha256: string;
};

/** O que o índice já guarda de um arquivo; `hashedAtMs` é quando o sha256 foi calculado. */
export type KnownManifestEntry = Pick<VaultManifestEntry, "sha256" | "mtimeMs" | "size"> & { hashedAtMs: number };

/** `revision` identifica o conteúdo lido; null quando não há arquivo válido. */
export type RoutineFile = { routine: Routine; revision: string | null; issue: VaultIssue | null };

export type RoutineWrite = { ok: true; revision: string } | { ok: false; reason: "invalid" | "changed" };

export interface VaultPort {
  /** Arquivo inválido: renomeia para hoje.invalid-<ts>.json e registra uma issue. */
  readToday(): Promise<TodaySession | null>;
  writeToday(s: TodaySession): Promise<void>;
  /** Move hoje.json para sessoes/<date>.json. */
  archiveToday(): Promise<void>;
  listSessions(sinceDate: string): Promise<TodaySession[]>;
  /** Com courseId, só lê o curso selecionado e as suas aulas. */
  listCourses(courseId?: string): Promise<{ courses: CourseSummary[]; issues: VaultIssue[] }>;
  readCourse(id: string): Promise<Result<Course>>;
  readLesson(ref: LessonRef): Promise<Result<Lesson>>;
  writeCourse(c: Course): Promise<void>;
  writeLesson(courseId: string, l: Lesson): Promise<void>;
  readProgress(): Promise<Progress>;
  writeProgress(p: Progress): Promise<void>;
  /** Respostas dos passos das aulas; vazio quando passos.json não existe. */
  readStepAnswers(): Promise<StepAnswersFile>;
  writeStepAnswers(answers: StepAnswersFile): Promise<void>;
  /** Estudos arquivados, em estudos.json; vazio quando o arquivo não existe. */
  readStudies(): Promise<Studies>;
  writeStudies(studies: Studies): Promise<void>;
  /** Rotina de rotina.json; vazia quando o arquivo não existe. Arquivo inválido fica no lugar e vira issue. */
  readRoutine(): Promise<RoutineFile>;
  /** Só grava se o arquivo ainda é o da `revision` lida; nunca por cima de um arquivo inválido. */
  writeRoutine(routine: Routine, revision: string | null): Promise<RoutineWrite>;
  readProfile(): Promise<Profile | null>;
  writeProfile(p: Profile): Promise<void>;
  /** Estado FSRS dos cartões; vazio quando revisao.json não existe. */
  readReviewState(): Promise<ReviewState>;
  writeReviewState(s: ReviewState): Promise<void>;
  /** Avaliações dos dias do intervalo (datas locais AAAA-MM-DD, inclusivas), por dia e em ordem de gravação. */
  listAssessments(range?: { from?: string; to?: string }): Promise<Assessment[]>;
  /** Insere ou substitui por id, no arquivo do dia local de `answeredAt`. */
  saveAssessment(a: Assessment): Promise<void>;
  readPlan(): Promise<Plan | null>;
  writePlan(p: Plan): Promise<void>;
  /** Grava em descobertas/ e devolve o caminho relativo; nome já usado ganha sufixo -2, -3... */
  writeDiscovery(entry: DiscoveryEntry): Promise<string>;
  readDiscovery(path: string): Promise<Result<DiscoveryEntry>>;
  /** Rumos de rumos/, do mais antigo ao mais novo. Arquivo inválido fica no lugar, vira issue e é pulado. */
  listDirections(): Promise<DirectionRecord[]>;
  /** Grava um rumo novo em rumos/; nome já usado ganha sufixo -2, -3... */
  addDirection(file: DirectionFile): Promise<DirectionRecord>;
  /** Troca a escolha de um rumo existente; `false` se o arquivo sumiu ou está inválido. */
  chooseDirection(name: string, chosen: DirectionFile["chosen"]): Promise<boolean>;
  /** Guardados de entrada/ (todos os status), do mais antigo ao mais novo; arquivo inválido vira issue e é pulado. */
  listSaved(): Promise<SavedItem[]>;
  /** Guardado de entrada/<id>.json; null quando não existe ou é inválido (vira issue). */
  readSaved(id: string): Promise<SavedItem | null>;
  /** Grava entrada/<id>.json; nome já usado ganha sufixo -2, -3... */
  addSaved(draft: SavedDraft): Promise<SavedItem>;
  /** Sobrescreve entrada/<id>.json; rejeita item inválido. */
  writeSaved(item: SavedItem): Promise<void>;
  readConversation(date: string): Promise<ConversationEntry[]>;
  /** O dia mais recente antes de `date` com alguma entrada na conversa geral. */
  readLastConversationBefore(date: string): Promise<{ date: string; entries: ConversationEntry[] } | null>;
  appendConversation(date: string, e: ConversationEntry): Promise<void>;
  /** Chat contínuo do estudo, em conversas/cursos/<courseId>.jsonl. */
  readCourseConversation(courseId: string): Promise<ConversationEntry[]>;
  appendCourseConversation(courseId: string, e: ConversationEntry): Promise<void>;
  /**
   * Arquivos conhecidos do vault, ordenados por caminho, com o sha256 do conteúdo.
   * Com `known` (chave = caminho), o hash só é recalculado se tamanho ou mtime mudaram ou se o arquivo era recente demais quando foi hasheado.
   */
  manifest(known?: ReadonlyMap<string, KnownManifestEntry>): Promise<VaultManifestEntry[]>;
  lessonFilePath(ref: LessonRef): string;
  issues(): VaultIssue[];
  watch(listener: (topics: VaultTopic[]) => void): () => void;
}
