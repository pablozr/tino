import { localizeAgentAction, localizeChatStatus, localizeToolStepLabel } from "@tino/agent";
import { buildTutorContext, interruptedReply, toLocalDate } from "@tino/core";
import type { ActivityStep, AgentAction, ChatRequest, ChatStreamEvent, ConversationEntry, LanguagePreference, TutorPort, VaultPort } from "@tino/core";

import { claudeCatalogId } from "../config/engine-catalog.ts";
import { localizeConversationEntry, localizeErrorMessage } from "../conversation-messages.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { generalFocus, profileExists } from "./general-focus.ts";

/** Turnos em andamento, por cofre e conversa (a geral usa a chave vazia). */
const running = new WeakMap<VaultPort, Map<string, number>>();

export function isAnswering(vault: VaultPort, courseId = ""): boolean {
  return (running.get(vault)?.get(courseId) ?? 0) > 0;
}

export async function runChatTurn(deps: Parameters<typeof answerTurn>[0]): Promise<void> {
  const turns = running.get(deps.vault) ?? new Map<string, number>();
  running.set(deps.vault, turns);
  const key = deps.req.context?.courseId ?? "";
  turns.set(key, (turns.get(key) ?? 0) + 1);
  try {
    await answerTurn(deps);
  } finally {
    turns.set(key, (turns.get(key) ?? 1) - 1);
  }
}

/**
 * Um turno de conversa: contexto, eventos do orientador para `send`, e a resposta gravada no disco
 * antes de o `done` sair. Com `context.courseId`, é o chat contínuo do estudo (conversas/cursos/<curso>.jsonl);
 * sem ele, a conversa geral do dia. O `signal` aborta quando o cliente fecha a conexão.
 */
async function answerTurn(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  req: ChatRequest;
  signal: AbortSignal;
  send: (ev: ChatStreamEvent) => void;
  now: () => Date;
  modelChoice?: Parameters<TutorPort["chat"]>[0]["modelChoice"];
  reportModel?: boolean;
  language?: LanguagePreference;
}): Promise<void> {
  const { vault, tutor, req, signal, send, now } = deps;
  const language = await currentLanguage(deps.language);
  const date = toLocalDate(now());

  const courseId = req.context?.courseId;
  const [hasProfile, recent, previousDay, saved, courses, progress, focus] = await Promise.all([
    profileExists(vault),
    courseId ? vault.readCourseConversation(courseId) : vault.readConversation(date),
    // Um arquivo antigo que não abre não pode impedir a conversa de hoje.
    courseId ? null : vault.readLastConversationBefore(date).catch(() => null),
    vault.listSaved(),
    courseId ? vault.listCourses() : null,
    courseId ? vault.readProgress() : null,
    courseId ? null : generalFocus(vault, date),
  ]);
  const course = courses?.courses.find((c) => c.id === courseId);
  const append = (entry: ConversationEntry) => (courseId ? vault.appendCourseConversation(courseId, entry) : vault.appendConversation(date, entry));
  const lessonRef = req.context?.lessonRef;
  const lesson = lessonRef ? await vault.readLesson(lessonRef) : null;
  // "Tentar de novo" numa pergunta sem resposta: ela já está gravada e não entra duas vezes, no arquivo nem no contexto.
  const last = recent.at(-1);
  const unanswered = last?.role === "user" && last.text === req.message;
  const context = buildTutorContext({
    profileExists: hasProfile,
    ...(lessonRef && lesson?.ok ? { lesson: { ref: lessonRef, title: lesson.value.title, objective: lesson.value.objective } } : {}),
    recent: unanswered ? recent.slice(0, -1) : recent,
    previousDay,
    saved,
    ...(req.context?.savedId ? { savedId: req.context.savedId } : {}),
    ...(course && progress ? { study: { course, progress } } : {}),
    ...focus,
  });

  if (signal.aborted) return;
  if (!unanswered) await append({ at: now().toISOString(), role: "user", text: req.message });

  const started = now();
  let lastActivity: Date | null = null;
  const texts: string[] = [];
  let draft = "";
  const steps = new Map<string, Omit<ActivityStep, "ok" | "ms"> & Partial<Pick<ActivityStep, "ok" | "ms">>>();
  const actions: AgentAction[] = [];
  let error: ConversationEntry["error"];
  let codex: { engine: "codex"; model: string } | undefined;
  let model: string | undefined;
  try {
    for await (const ev of tutor.chat({
      message: req.message, context, signal,
      onEngine: (engine, model) => { codex = { engine, model }; },
      ...(deps.modelChoice ? { modelChoice: deps.modelChoice } : {}),
      ...(deps.reportModel ? { onModel: (id) => { model = id; } } : {}),
    })) {
      // O que o orientador já fez fica registrado, mesmo que a conexão tenha fechado: depois disso só as ações interessam.
      if (ev.type === "action") actions.push(ev.action);
      if (signal.aborted) continue;
      if (ev.type === "text") {
        texts.push(ev.text);
        draft = "";
      } else if (ev.type === "text_delta") draft += ev.text;
      else if (ev.type === "thinking") lastActivity = now();
      else if (ev.type === "step_start") {
        lastActivity = now();
        steps.set(ev.id, { kind: ev.kind, label: ev.label, ...(ev.detail ? { detail: ev.detail } : {}) });
      } else if (ev.type === "step_end") {
        lastActivity = now();
        const step = steps.get(ev.id);
        if (step) steps.set(ev.id, { ...step, ok: ev.ok, ms: ev.ms });
      } else if (ev.type === "error") error ??= { kind: ev.kind, message: ev.message };
      if (ev.type === "step_start") send({ ...ev, label: localizeToolStepLabel(ev.label, language) });
      else if (ev.type === "status") send({ ...ev, text: localizeChatStatus(ev.text, language) });
      else if (ev.type === "error") send({ ...ev, message: localizeErrorMessage({ kind: ev.kind, message: ev.message }, language).message });
      else if (ev.type === "action") send({ ...ev, action: localizeAgentAction(ev.action, language) });
      else send(ev);
    }
  } catch {
    if (!signal.aborted) {
      error ??= { kind: "unknown", message: serverMessages.pt.tutorFailedMidResponse };
      send({ type: "error", ...localizeErrorMessage(error, language) });
    }
  }

  const interrupted = signal.aborted;
  if (draft) texts.push(draft);
  const text = texts.join("\n\n");
  if (interrupted) {
    // Sem texto, mas com algo já feito, a conversa precisa registrar o que foi feito.
    if (text.trim() === "" && actions.length === 0) return;
    error = interruptedReply;
  }
  const finished = [...steps.values()].flatMap((step) => (step.ok === undefined || step.ms === undefined ? [] : [{ ...step, ok: step.ok, ms: step.ms }]));
  const entry: ConversationEntry = {
    at: now().toISOString(),
    role: "assistant",
    text,
    ...(codex ? { engine: codex.engine } : {}),
    ...(lastActivity ? { activity: { ms: Math.max(0, lastActivity.getTime() - started.getTime()), steps: finished } } : {}),
    ...(actions.length > 0 ? { actions } : {}),
    ...(error ? { error } : {}),
  };
  await append(entry);
  if (!signal.aborted) {
    const responder = codex ?? (model ? { engine: "claude" as const, model: claudeCatalogId(model) } : undefined);
    send({ type: "done", entry: localizeConversationEntry(entry, language), ...(!error ? responder : undefined) });
  }
}
