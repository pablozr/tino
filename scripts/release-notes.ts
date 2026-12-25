import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const GROUPS = [
  { type: "feat", title: "Features", pt: "Novidades" },
  { type: "fix", title: "Fixes", pt: "Correções" },
  { type: "perf", title: "Performance", pt: "Desempenho" },
  { type: "revert", title: "Reverts", pt: "Mudanças desfeitas" },
];
type Change = { scope: string | undefined; summary: string; breaking: boolean };
type Section = { heading: string; entries: Map<string, Change[]> };

function renderSection({ heading, entries }: Section): string {
  const groups = GROUPS.flatMap(({ type, title }) => {
    const changes = entries.get(type);
    if (!changes) return [];
    const lines = changes.toReversed().map(({ scope, summary, breaking }) =>
      `- ${scope ? `**${scope}:** ` : ""}${summary}${breaking ? " (**breaking**)" : ""}`);
    return [`### ${title}\n\n${lines.join("\n")}`];
  });
  return [`## ${heading}`, ...groups].join("\n\n");
}

function releaseSections(ref: string, publicNotes: boolean): Section[] {
  const git = (args: string[]) => execFileSync("git", args, { encoding: "utf8" });
  if (git(["rev-parse", "--is-shallow-repository"]).trim() === "true") {
    throw new Error("São necessários o histórico completo e as tags do Git.");
  }
  const commit = git(["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]).trim();
  const fields = git([
    "log", "-z", "--first-parent", "--no-show-signature", "--decorate=full", "--decorate-refs=refs/tags/v*",
    "--format=%cs%x00%D%x00%P%x00%s%x00%b", commit, "--",
  ]).split("\0");

  const sections: Section[] = [];
  const requestedTag = ref.replace(/^refs\/tags\//, "");
  let section: Section = { heading: "Unreleased", entries: new Map() };
  for (let i = 0; i + 4 < fields.length; i += 5) {
    const [date = "", decorations = "", parents = "", subject = "", body = ""] = fields.slice(i, i + 5);
    const tags = decorations.split(", ").flatMap((decoration) => {
      const tag = /^tag: refs\/tags\/(v\d+\.\d+\.\d+)$/.exec(decoration)?.[1];
      return tag ? [tag] : [];
    });
    const tag = i === 0 && tags.includes(requestedTag) ? requestedTag : tags[0];
    // Na prévia, inclusive no dia de uma publicação, nunca recicle as notas da última tag.
    if (publicNotes && tag && (i !== 0 || tag !== requestedTag)) break;
    if (tag) {
      if (section.heading !== "Unreleased" || section.entries.size > 0) sections.push(section);
      section = { heading: `${tag} (${date})`, entries: new Map() };
    }

    if (parents.includes(" ")) continue;
    const match = /^(feat|fix|perf|revert)(?:\(([a-z0-9][a-z0-9-]*)\))?(!)?: (.+)$/.exec(subject);
    if (!match) continue;
    const [, type = "", scope, marker, summary = ""] = match;
    const breaking = Boolean(marker) || /^BREAKING[ -]CHANGE: /m.test(body);
    const lines = section.entries.get(type) ?? [];
    lines.push({ scope, summary, breaking });
    section.entries.set(type, lines);
  }
  sections.push(section);
  return sections;
}

// Os títulos dos PRs seguem a convenção em inglês. Agrupe-os por assunto sem reproduzir texto livre.
const topics: [RegExp, string][] = [
  [/list models from the installed CLIs/i, "O seletor mostra os modelos que o Claude Code e o Codex instalados oferecem, e um pop-up avisa e atualiza o Tino, o Claude Code e o Codex com um clique."],
  [/explain missing Claude Code states/i, "Claude Code ausente ou sem login: o Tino mostra o que fazer e permite tentar de novo a correção pendente."],
  [/clipboard refuses a copy/i, "Aviso quando o Windows não deixa copiar um texto; o texto continua na tela para copiar à mão."],
  [/ask one question mark per interview message/i, "A entrevista inicial faz uma pergunta por mensagem."],
  [/clarify missing lesson and broken vault errors/i, "Aviso claro quando a aula não existe ou um arquivo da pasta dos estudos está com problema, sem apagar nada."],
  [/show and copy the Codex pilot sign-in command/i, "Configurações > Provedores mostra o comando de login do piloto Codex para copiar."],
  [/create the Codex pilot profile and teach its login command/i, "O Tino cria o perfil do piloto Codex e mostra o comando de login certo no PowerShell, sem mexer no perfil padrão."],
  [/show the next review date/i, "A tela Hoje mostra a data da próxima revisão."],
  [/keep the chat draft while visiting settings/i, "O texto da conversa fica guardado enquanto você abre as configurações."],
  [/show which provider and model answered/i, "Com o seletor ativado, você vê qual assistente e modelo responderam."],
  [/render lesson formulas/i, "As aulas exibem fórmulas matemáticas formatadas."],
  [/preserve partial chat replies/i, "Ao interromper uma resposta, você mantém a parte que já recebeu."],
  [/count only pending items/i, "O resumo do dia de revisão conta apenas os cartões pendentes."],
  [/summarize long chat history/i, "Ao reabrir uma conversa longa, o orientador usa um resumo do histórico."],
  [/load course details on demand/i, "O orientador carrega os detalhes de cada curso só quando precisa deles."],
  [/cache local typescript/i, "Verificação de tipos durante o desenvolvimento"],
  [/high contrast|system colors/i, "Alto contraste no Windows"],
  [/screen reader|narrator|accessible|accessibility|announce/i, "Leitores de tela e acessibilidade"],
  [/keyboard|focus on|focus the|shortcut|tab stop|hotkey/i, "Navegação pelo teclado"],
  [/zoom|narrow|reflow|reduced motion/i, "Leitura com zoom e adaptação da tela"],
  [/auto.?update|automatic update|update installed/i, "Atualização automática do Tino"],
  [/login|sign.in|auth steps/i, "Conexão da conta do orientador"],
  [/provider|model picker|model preferences|engine|codex/i, "Escolha do assistente e do modelo de conversa"],
  [/formula|latex|mathml/i, "Fórmulas matemáticas nas aulas"],
  [/today|review|pending/i, "Plano de hoje e cartões de revisão"],
  [/chat|repl(y|ies)|conversation/i, "Conversa com o orientador"],
  [/lesson|authoring|concept map/i, "Aulas e mapas de conceitos"],
  [/discovery|discoveries|proposal/i, "Pesquisa de novos assuntos"],
  [/mcp|claude desktop/i, "Integração com outros aplicativos"],
  [/vault|study state|progress/i, "Cofre e progresso de estudo"],
];
const areas = new Map([
  ["desktop", "Aplicativo para Windows"], ["web", "Telas de estudo"], ["agent", "Orientador"],
  ["server", "Servidor local"], ["vault", "Cofre de estudos"], ["core", "Organização dos estudos"],
  ["evals", "Avaliação das respostas do orientador"], ["index", "Busca"],
]);

function renderPublicNotes(section: Section): string {
  const groups: string[] = [];
  for (const { type, pt } of GROUPS) {
    const links = new Map<string, string[]>();
    for (const { scope, summary, breaking } of section.entries.get(type) ?? []) {
      const number = /\(#(\d+)\)$/.exec(summary)?.[1];
      if (!number) continue;
      const category = areas.get(scope ?? "") ?? "Outras mudanças";
      const topic = scope === "evals" || type === "revert"
        ? category
        : topics.find(([pattern]) => pattern.test(summary))?.[1] ?? category;
      const label = breaking ? `${topic} (mudança incompatível)` : topic;
      const items = links.get(label) ?? [];
      items.push(`[#${number}](https://github.com/pablozr/tino/pull/${number})`);
      links.set(label, items);
    }
    if (links.size) {
      const lines = Array.from(links, ([label, items]) => `- ${label} · ${items.join(", ")}`);
      groups.push(`### ${pt}\n\n${lines.join("\n")}`);
    }
  }
  return groups.join("\n\n") || "Nenhuma mudança para destacar nesta versão.";
}

try {
  const { values } = parseArgs({
    options: {
      ref: { type: "string", default: "origin/main" },
      notes: { type: "boolean", default: false },
      "pt-br": { type: "boolean", default: false },
      output: { type: "string" },
    },
  });
  const sections = releaseSections(values.ref, values["pt-br"]);
  const markdown = values["pt-br"] ? renderPublicNotes(sections[0]!) : values.notes
    ? renderSection(sections[0]!)
    : ["# Changelog", "Gerado a partir dos Conventional Commits.", ...sections.map(renderSection)].join("\n\n");
  if (values.output) writeFileSync(values.output, `${markdown}\n`, "utf8");
  else process.stdout.write(`${markdown}\n`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
