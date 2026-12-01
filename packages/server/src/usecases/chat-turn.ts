import { buildTutorContext, toLocalDate } from "@tino/core";
import type { AgentAction, ChatRequest, ChatStreamEvent, ConversationEntry, TutorPort, VaultPort } from "@tino/core";

/**
 * Um turno de conversa: contexto, eventos do orientador para `send`, e a resposta gravada no disco
 * antes de o `done` sair. O `signal` aborta quando o cliente fecha a conexão.
 */
export async function runChatTurn(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  req: ChatRequest;
  signal: AbortSignal;
  send: (ev: ChatStreamEvent) => void;
  now: () => Date;
}): Promise<void> {
  const { vault, tutor, req, signal, send, now } = deps;
  const date = toLocalDate(now());

  const [profile, recent, saved] = await Promise.all([vault.readProfile(), vault.readConversation(date), vault.listSaved()]);
  const lessonRef = req.context?.lessonRef;
  const lesson = lessonRef ? await vault.readLesson(lessonRef) : null;
  const context = buildTutorContext({
    profileExists: profile !== null,
    ...(lessonRef && lesson?.ok ? { lesson: { ref: lessonRef, title: lesson.value.title, objective: lesson.value.objective } } : {}),
    recent,
    saved,
    ...(req.context?.savedId ? { savedId: req.context.savedId } : {}),
  });

  await vault.appendConversation(date, { at: now().toISOString(), role: "user", text: req.message });

  let text = "";
  const actions: AgentAction[] = [];
  let error: ConversationEntry["error"];
  try {
    for await (const ev of tutor.chat({ message: req.message, context, signal })) {
      if (ev.type === "text") text += ev.text;
      else if (ev.type === "action") actions.push(ev.action);
      else if (ev.type === "error") error ??= { kind: ev.kind, message: ev.message };
      send(ev);
    }
  } catch {
    error = { kind: "unknown", message: "O orientador falhou no meio da resposta." };
    send({ type: "error", ...error });
  }

  const entry: ConversationEntry = {
    at: now().toISOString(),
    role: "assistant",
    text,
    ...(actions.length > 0 ? { actions } : {}),
    ...(error ? { error } : {}),
  };
  await vault.appendConversation(date, entry);
  send({ type: "done", entry });
}
