import { z } from "zod";
import { runStructuredQuery } from "../../structured/structured-query.ts";
import type { ToolContext } from "../../tools/tool-context.ts";
import { loadPrompt, renderTemplate } from "../prompt-files.ts";

const signalSchema = z.object({ muda: z.boolean() });

/** Se a aula depende de algo que muda, como lei, preço ou versão. Sem resposta a tempo, diz que sim: na dúvida, o autor pesquisa. */
export async function dependsOnChange(
  ctx: Pick<ToolContext, "runtime" | "models" | "env" | "cwd" | "limits" | "signal" | "now" | "parentRunId" | "onRun">,
  lesson: { courseTitle: string; courseGoal: string; lessonTitle: string; concepts: string; brief: string },
): Promise<boolean> {
  const user = loadPrompt("source-signal.user");
  const system = loadPrompt("source-signal.system");
  const answer = await runStructuredQuery({
    runtime: ctx.runtime,
    schema: signalSchema,
    model: ctx.models.session,
    env: ctx.env,
    cwd: ctx.cwd,
    system: { ...system, version: `${system.version}+${user.version}` },
    prompt: renderTemplate(user.text, lesson),
    limits: ctx.limits.sourceSignal,
    web: false,
    effort: "low",
    validate: (value) => ({ ok: true, value }),
    kind: "author",
    signal: ctx.signal,
    now: ctx.now,
    parentRunId: ctx.parentRunId,
    onRun: ctx.onRun,
  });
  return answer.ok ? answer.value.muda : true;
}
