import type { SDKMessage, SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import type { createRunRecorder } from "./run-recorder.ts";

/** Lê até o `result` do turno sem fechar o iterador (a query de conversa continua viva depois). */
export async function consumeTurn(
  iter: AsyncIterator<SDKMessage>,
  opts: { recorder: ReturnType<typeof createRunRecorder>; onMessage?: (message: SDKMessage) => void; maxToolRounds: number | null; onLimit: () => void },
): Promise<{ result: SDKResultMessage | null; assistantError: string | null; limited: boolean }> {
  let assistantError: string | null = null;
  let limited = false;
  for (;;) {
    const next = await iter.next();
    if (next.done) return { result: null, assistantError, limited };
    const message = next.value;
    opts.recorder.onMessage(message);
    opts.onMessage?.(message);
    if (message.type === "assistant" && message.error) assistantError = message.error;
    if (message.type === "assistant" && !limited && opts.maxToolRounds !== null && opts.recorder.toolRounds() > opts.maxToolRounds) {
      limited = true;
      opts.onLimit();
    }
    if (message.type === "result") return { result: message, assistantError, limited };
  }
}
