import { directionProblems, directionResearchSchema, toLocalDate } from "@tino/core";
import type { AbortSignalLike, DirectionBrief, DirectionRecord, DirectionResearch, Result, TutorErrorKind } from "@tino/core";
import { tutorErrorMessage } from "../../errors/classify-error.ts";
import { agentMessages } from "../../messages.ts";
import { normalizeUrl, runStructuredQuery } from "../../structured/structured-query.ts";
import type { AgentDeps } from "../../tools/tool-context.ts";
import { loadPrompt, localizedPrompt, renderTemplate } from "../prompt-files.ts";
import { unsupportedNumbers } from "./page-numbers.ts";

/** Texto de fora dentro de um bloco do pedido: sem `<`, ele não consegue fechar o bloco. */
const asData = (text: string) => text.replaceAll("<", "‹");

function previousSummary(previous: DirectionRecord | null): string {
  if (!previous) return "(nenhum)";
  const chosen = previous.directions.find((direction) => direction.id === previous.chosen?.directionId);
  const lines = previous.directions.map((direction) => `- ${direction.title} (${direction.stance}): ${direction.whyNow} Mudaria se: ${direction.wouldChange}`);
  const sources = previous.directions.flatMap((direction) => direction.sources.map((source) => `- ${source.url}`));
  return [`Data: ${previous.date}`, ...lines, `Escolhida: ${chosen?.title ?? "nenhuma"}`, "Fontes já usadas:", ...new Set(sources)].join("\n");
}

function researchProblems(
  value: DirectionResearch,
  { today, hasPrevious, fetchedUrls, pages }: { today: string; hasPrevious: boolean; fetchedUrls: ReadonlySet<string>; pages: ReadonlyMap<string, string> },
): string[] {
  const problems = directionProblems(value, today);
  const cited = [...value.directions.flatMap((direction) => direction.sources), ...value.changes, ...value.ignore];
  for (const url of new Set(cited.map((source) => source.url))) {
    if (!fetchedUrls.has(normalizeUrl(url))) problems.push(`- a fonte ${url} não foi lida com WebFetch nesta pesquisa`);
  }
  const stated = [...value.directions.flatMap((direction) => direction.sources), ...value.changes].map(({ url, claim }) => ({ url, text: claim }));
  for (const { url, text } of [...stated, ...value.ignore.map(({ url, why }) => ({ url, text: why }))]) {
    const page = pages.get(normalizeUrl(url));
    if (page === undefined) continue;
    for (const number of unsupportedNumbers(text, [page])) problems.push(`- o número ${number} não está na leitura de ${url}; use o que a página diz ou tire o número`);
  }
  for (const { id, whyNow, for: pros, against } of value.directions) {
    for (const number of unsupportedNumbers([whyNow, ...pros, ...against].join("\n"), [...pages.values()], "percent")) {
      problems.push(`- a direção ${id} cita ${number}, que não está em nenhuma página lida; tire o número ou cite a página`);
    }
  }
  for (const { id, sources } of value.directions) {
    if (new Set(sources.map((source) => normalizeUrl(source.url))).size !== sources.length) problems.push(`- a direção ${id} tem fonte repetida; cite páginas distintas`);
  }
  if (!hasPrevious && value.changes.length > 0) problems.push("- não há rumo anterior; deixe changes vazio");
  return problems;
}

/**
 * Pesquisa de rumo no mesmo papel `research` da descoberta: só WebSearch e WebFetch. Do aluno vai apenas `brief`, que ele
 * leu e confirmou; o perfil não entra. Cada URL citada tem de ter sido lida nesta execução. Não grava: quem chama decide.
 */
export async function researchDirection(
  deps: AgentDeps,
  input: { brief: DirectionBrief; previous: DirectionRecord | null; signal: AbortSignalLike },
): Promise<Result<DirectionResearch, { kind: TutorErrorKind; message: string }>> {
  const { brief, previous } = input;
  const today = toLocalDate(deps.now());
  const system = localizedPrompt("research-direction.system", deps.language ? await deps.language() : "pt");
  const user = loadPrompt("research-direction.user");
  const found = await runStructuredQuery({
    runtime: deps.runtime,
    schema: directionResearchSchema,
    model: deps.models.research,
    env: deps.env,
    cwd: deps.cwd,
    system: { ...system, version: `${system.version}+${user.version}` },
    prompt: renderTemplate(user.text, {
      today,
      work: asData(brief.work),
      goal: asData(brief.goal),
      weighs: asData(brief.weighs),
      weeklyMinutes: String(brief.weeklyMinutes),
      region: asData(brief.region ?? "(não informada)"),
      clue: asData(brief.clue ?? "(nenhum)"),
      previous: asData(previousSummary(previous)),
    }),
    limits: deps.limits.research,
    web: true,
    validate: (value, { fetchedUrls, pages, lastAttempt }) => {
      const problemsIn = (candidate: DirectionResearch) => researchProblems(candidate, { today, hasPrevious: previous !== null, fetchedUrls, pages });
      const problems = problemsIn(value);
      if (problems.length === 0) return { ok: true, value };
      // Sem mais conserto a pedir, um item ruim de `ignore` sai sozinho: nenhuma direção se apoia nele.
      if (lastAttempt && problemsIn({ ...value, ignore: [] }).length === 0) {
        return { ok: true, value: { ...value, ignore: value.ignore.filter((item) => problemsIn({ ...value, ignore: [item] }).length === 0) } };
      }
      return { ok: false, error: problems };
    },
    kind: "research",
    signal: input.signal,
    now: deps.now,
    parentRunId: null,
    onRun: deps.onRun,
  });
  if (found.ok) return found;
  // A tela mostra só a mensagem geral; sem isto, o motivo da recusa se perde.
  if (found.error.kind === "invalid") {
    console.warn(`research: resposta recusada\n${found.error.message}`);
    return { ok: false, error: { kind: "invalid", message: agentMessages.pt.researchInvalid } };
  }
  return { ok: false, error: { kind: found.error.kind, message: tutorErrorMessage(found.error.kind) } };
}
