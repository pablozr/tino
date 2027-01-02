import type { AbortSignalLike, Discovery, IndexPort, Language, ModelConfig, RunRecord, SessionDraft, TutorEvent, VaultPort } from "@tino/core";
import type { Limits } from "../config/limits.ts";
import type { ModelRuntime } from "../runtime/model-runtime.ts";

/** Prévias de fix_lesson já feitas numa conversa do app (chave do conteúdo -> mensagem do aluno em que saiu). Só em memória. */
export type LessonPreviews = { turn: number; shown: Map<string, number> };

export type ToolContext = {
  vault: VaultPort;
  index: IndexPort;
  limits: Limits;
  models: ModelConfig;
  env: Record<string, string>;
  cwd: string;
  now: () => Date;
  runtime: ModelRuntime;
  /** Fila de escrita do app: ler-modificar-gravar de arquivos que o app também grava passa por ela. Não é reentrante. */
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
  /** Título da página de um link, ou null; nunca lança. Chamar fora de `serialize`. */
  fetchTitle: (url: string) => Promise<string | null>;
  /** Chamadas por ferramenta no turno atual, para `limits.chat.perMessage`. */
  counters: Map<string, number>;
  /** Trocados a cada turno pelo chat. */
  emit: (event: TutorEvent) => void;
  onCall: (call: { name: string; ok: boolean; errorCode: string | null; durationMs: number }) => void;
  onRun: (record: RunRecord) => void;
  signal: AbortSignalLike;
  parentRunId: string | null;
  /** Última descoberta validada e gravada enquanto esta conversa do SDK estiver aberta. */
  lastDiscovery?: { path: string; proposals: Discovery["proposals"] };
  /** Prévias desta conversa. Sem isso (MCP, autor) não há aluno para ver a prévia, e fix_lesson não grava. */
  lessonPreviews?: LessonPreviews;
  /** Preenchido por `propose_session`. */
  proposed: { draft: SessionDraft | null };
  /** Idioma escolhido no app para as respostas da IA; sem ele, português. */
  language?: () => Promise<Language>;
  /** O autor lê de 2 a 4 páginas antes de escrever a aula e as cita. Desligado sem ele. */
  authorSources?: boolean;
};

/** O que o conversador e o gerador de sessão recebem da composição; o resto do contexto é por turno. */
export type AgentDeps = Pick<ToolContext, "vault" | "index" | "limits" | "models" | "env" | "cwd" | "now" | "runtime" | "serialize" | "fetchTitle" | "onRun" | "language" | "authorSources"> & {
  onApiKeySource: (source: string) => void;
  selectChatRuntime?: () => Promise<{ model: string; open: (ctx: ToolContext) => ModelRuntime } | null>;
};
