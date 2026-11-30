import { homedir } from "node:os";
import type { createClaudeTutor } from "@tino/agent";
import { sanitizeMessage } from "./sanitize-transcript.ts";

type QueryFn = NonNullable<Parameters<typeof createClaudeTutor>[0]["queryFn"]>;
type Sink = ({ kind: "sdk"; turn: number; message: Record<string, unknown> } | { kind: "tool"; turn: number; name: string; isError: boolean })[];

/** Envolve o `queryFn` e acumula em `sink` as mensagens sanitizadas e o resultado de cada ferramenta. Cada chamada ao `queryFn` é um turno. */
export function recordQueryFn(inner: QueryFn, sink: Sink): QueryFn {
  let nextTurn = 0;
  return ({ prompt, options, tools }) => {
    const turn = nextTurn++;
    const paths = { vault: options.cwd ?? "", home: homedir() };
    const query = inner({
      prompt,
      options,
      tools: {
        call: async (name, input) => {
          const outcome = await tools.call(name, input);
          sink.push({ kind: "tool", turn, name, isError: !outcome.ok });
          return outcome;
        },
      },
    });
    async function* record() {
      for await (const message of query) {
        const clean = sanitizeMessage(message, paths);
        if (clean) sink.push({ kind: "sdk", turn, message: clean });
        yield message;
      }
    }
    return Object.assign(record(), { interrupt: () => query.interrupt(), close: () => query.close() });
  };
}
