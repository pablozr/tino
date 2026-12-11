import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const GROUPS = [
  { type: "feat", title: "Features" },
  { type: "fix", title: "Fixes" },
  { type: "perf", title: "Performance" },
  { type: "revert", title: "Reverts" },
];
type Section = { heading: string; entries: Map<string, string[]> };

function renderSection({ heading, entries }: Section): string {
  const groups = GROUPS.flatMap(({ type, title }) => {
    const changes = entries.get(type);
    return changes ? [`### ${title}\n\n${changes.reverse().join("\n")}`] : [];
  });
  return [`## ${heading}`, ...groups].join("\n\n");
}

function releaseSections(ref: string): Section[] {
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
    if (tag) {
      if (section.heading !== "Unreleased" || section.entries.size > 0) sections.push(section);
      section = { heading: `${tag} (${date})`, entries: new Map() };
    }

    if (parents.includes(" ")) continue;
    const match = /^(feat|fix|perf|revert)(?:\(([a-z0-9][a-z0-9-]*)\))?(!)?: (.+)$/.exec(subject);
    if (!match) continue;
    const [, type = "", scope, marker, summary] = match;
    const breaking = marker || /^BREAKING[ -]CHANGE: /m.test(body);
    const lines = section.entries.get(type) ?? [];
    lines.push(`- ${scope ? `**${scope}:** ` : ""}${summary}${breaking ? " (**breaking**)" : ""}`);
    section.entries.set(type, lines);
  }
  sections.push(section);
  return sections;
}

try {
  const { values } = parseArgs({
    options: {
      ref: { type: "string", default: "origin/main" },
      notes: { type: "boolean", default: false },
      output: { type: "string" },
    },
  });
  const sections = releaseSections(values.ref);
  const markdown = values.notes
    ? renderSection(sections[0]!)
    : ["# Changelog", "Gerado a partir dos Conventional Commits.", ...sections.map(renderSection)].join("\n\n");
  if (values.output) writeFileSync(values.output, `${markdown}\n`, "utf8");
  else process.stdout.write(`${markdown}\n`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
