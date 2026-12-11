import type { SDKMessage, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import type { QueryFn } from "./query-fn.ts";
import type { ToolOutcome } from "../../tools/tool-result.ts";
import { assistantToolUse, resultMessage, toolResultMessage } from "./sdk-messages.test-data.ts";

/** Um passo do roteiro: mensagem pronta, chamada de ferramenta (roda no ToolRunner) ou espera até `interrupt()`. */
type Step = SDKMessage | { tool: string; input: unknown; id?: string } | { hang: true };

/**
 * queryFn falso. Cada item de `turns` é a resposta a uma mensagem do aluno; query de texto único usa o primeiro item restante.
 * Depois de `interrupt()` o turno corta e termina com um result de erro.
 */
export function createFakeQuery(turns: Step[][]) {
  const calls: Parameters<QueryFn>[0][] = [];
  const received: string[] = [];
  const receivedContent: SDKUserMessage["message"]["content"][] = [];
  const toolOutcomes: ToolOutcome[] = [];
  const state = { closed: 0, interrupted: 0 };

  const queryFn: QueryFn = (args) => {
    calls.push(args);
    let interrupted = false;
    let wake: (() => void) | null = null;

    async function* playTurn(): AsyncGenerator<SDKMessage> {
      let finished = false;
      for (const step of turns.shift() ?? [resultMessage()]) {
        if (interrupted) break;
        if ("hang" in step) {
          await new Promise<void>((resolve) => (wake = resolve));
        } else if ("tool" in step) {
          const id = step.id ?? `toolu_${toolOutcomes.length + 1}`;
          yield assistantToolUse(step.tool, step.input, id);
          const outcome = await args.tools.call(step.tool, step.input);
          toolOutcomes.push(outcome);
          yield toolResultMessage(id, outcome.text);
        } else {
          yield step;
          finished = step.type === "result";
        }
      }
      if (!finished) yield resultMessage({ subtype: "error_during_execution" });
    }

    async function* run(): AsyncGenerator<SDKMessage> {
      if (typeof args.prompt === "string") {
        receivedContent.push(args.prompt);
        received.push(args.prompt);
        yield* playTurn();
        return;
      }
      for await (const message of args.prompt) {
        const { content } = message.message;
        receivedContent.push(content);
        received.push(typeof content === "string" ? content : content.flatMap((block) => block.type === "text" ? [block.text] : []).join(""));
        interrupted = false;
        yield* playTurn();
      }
    }

    const generator = run();
    return {
      [Symbol.asyncIterator]: () => generator,
      async interrupt() {
        interrupted = true;
        state.interrupted += 1;
        wake?.();
      },
      close() {
        state.closed += 1;
        void generator.return(undefined);
      },
    };
  };

  return { queryFn, calls, received, receivedContent, toolOutcomes, state };
}
