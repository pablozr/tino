import type { createClaudeTutor } from "@tino/agent";
import type { parseTranscript } from "./transcript.ts";

type QueryFn = NonNullable<Parameters<typeof createClaudeTutor>[0]["queryFn"]>;
type Message = ReturnType<QueryFn> extends AsyncIterable<infer M> ? M : never;
const PREFIX = "mcp__tino__";

/**
 * `queryFn` que reproduz uma transcrição gravada, sem chamar o modelo. Cada `tool_use` de ferramenta do Tino
 * é executado de verdade contra as ferramentas atuais: se a gravada deu certo e a atual dá erro, registra deriva.
 */
export function createReplayQueryFn(transcript: Pick<ReturnType<typeof parseTranscript>, "sdk" | "tools">) {
  const drift: string[] = [];
  let nextTurn = 0;
  const queryFn: QueryFn = ({ tools }) => {
    const turn = nextTurn++;
    const recorded = transcript.tools.filter((line) => line.turn === turn);
    async function* play(): AsyncGenerator<Message> {
      const lines = transcript.sdk.filter((line) => line.turn === turn);
      if (lines.length === 0) drift.push(`turno ${turn}: não há mensagens gravadas`);
      for (const { message } of lines) {
        yield message as unknown as Message;
        const content = (message["message"] as { content?: unknown } | undefined)?.content;
        if (message["type"] !== "assistant" || !Array.isArray(content)) continue;
        for (const block of content as { type?: string; name?: string; input?: unknown }[]) {
          if (block.type !== "tool_use" || !block.name?.startsWith(PREFIX)) continue;
          const name = block.name.slice(PREFIX.length);
          const outcome = await tools.call(name, block.input);
          const before = recorded.find((line) => line.name === name);
          if (before) recorded.splice(recorded.indexOf(before), 1);
          if (before && !before.isError && !outcome.ok) drift.push(`turno ${turn}: ${name} deu certo na gravação e agora falha: ${outcome.text.split("\n")[0]}`);
        }
      }
    }
    return Object.assign(play(), { interrupt: async () => undefined, close: () => undefined });
  };
  return { queryFn, drift };
}
