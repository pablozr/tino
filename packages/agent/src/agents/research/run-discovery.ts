import { discoverySchema, toLocalDate } from "@tino/core";
import type { Discovery } from "@tino/core";
import { researchingStatus } from "../../messages.ts";
import { loadPrompt, localizedPrompt, renderTemplate } from "../prompt-files.ts";
import { normalizeUrl, runStructuredQuery } from "../../structured/structured-query.ts";
import type { ToolContext } from "../../tools/tool-context.ts";
import { toolError, toolOk } from "../../tools/tool-result.ts";
import type { ToolOutcome } from "../../tools/tool-result.ts";

const ANCHOR_HOSTS = ["anthropic.com", "openai.com"];

const isAnchorUrl = (url: string) => {
  const host = new URL(url).hostname;
  return ANCHOR_HOSTS.some((anchor) => host === anchor || host.endsWith(`.${anchor}`));
};

function discoverySummary({ topic, proposals }: Discovery): string {
  const lines = [`# ${topic}`];
  for (const [i, proposal] of proposals.entries()) {
    lines.push("", `## ${i + 1}. ${proposal.title}`, proposal.why, `Nível: ${proposal.level}`, "Fontes:");
    for (const source of proposal.sources) lines.push(`- [${source.title}](${source.url})`);
  }
  return lines.join("\n");
}

/**
 * Pesquisa na web num query próprio (papel `research`, só WebSearch e WebFetch) e grava a descoberta em `descobertas/`.
 * Cada URL citada tem de ter sido lida com WebFetch nesta execução; senão o modelo recebe o problema na mesma sessão.
 */
export async function discoverTopics(ctx: ToolContext, input: { brief: string }): Promise<ToolOutcome> {
  const { brief } = input;
  const today = toLocalDate(ctx.now());
  const language = ctx.language ? await ctx.language() : "pt";
  const system = localizedPrompt("discover-topics.system", language);
  const user = loadPrompt("discover-topics.user");

  ctx.emit({ type: "status", text: researchingStatus() });
  const found = await runStructuredQuery({
    runtime: ctx.runtime,
    schema: discoverySchema,
    model: ctx.models.research,
    env: ctx.env,
    cwd: ctx.cwd,
    system: { ...system, version: `${system.version}+${user.version}` },
    prompt: renderTemplate(user.text, { today, brief }),
    limits: ctx.limits.research,
    web: true,
    validate: (value, { fetchedUrls }) => {
      const problems: string[] = [];
      for (const proposal of value.proposals) {
        const cited = new Set<string>();
        for (const source of proposal.sources) {
          const url = normalizeUrl(source.url);
          if (cited.has(url)) problems.push(`- a fonte ${source.url} está repetida na mesma proposta; cite fontes distintas`);
          else if (!fetchedUrls.has(url)) problems.push(`- a fonte ${source.url} não foi lida com WebFetch nesta pesquisa`);
          else if (source.kind === "anchor" && !isAnchorUrl(source.url)) problems.push(`- a fonte ${source.url} é anchor, mas o host não é ${ANCHOR_HOSTS.join(" nem ")}`);
          cited.add(url);
        }
      }
      return problems.length > 0 ? { ok: false, error: problems } : { ok: true, value };
    },
    kind: "research",
    signal: ctx.signal,
    now: ctx.now,
    parentRunId: ctx.parentRunId,
    onRun: ctx.onRun,
  });
  if (!found.ok) return toolError("upstream_failed", "Avise o aluno que a pesquisa falhou e ofereça tentar de novo; não repita a chamada agora.", [{ message: `a pesquisa falhou: ${found.error.message}` }]);

  const entry = { ...found.value, date: today, brief };
  const path = await ctx.serialize(() => ctx.vault.writeDiscovery(entry));
  ctx.lastDiscovery = { path, proposals: entry.proposals };
  ctx.index.markDirty();
  return toolOk(`OK descoberta gravada em ${path}.\n\n${discoverySummary(entry)}\n\nApresente as propostas com o porquê e as fontes e pergunte qual seguir. Se precisar de detalhes, use read_discovery_proposal. Não chame author_course antes da escolha.`);
}
