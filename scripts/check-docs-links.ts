import { readdirSync, readFileSync, type Dirent } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import type { Root, RootContent } from "hast";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

function markdownFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.isFile() && extname(path).toLowerCase() === ".md" ? [path] : [];
  });
}

function textContent(node: RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return "";
  if (node.tagName === "img") return String(node.properties.alt ?? "");
  return node.children.map(textContent).join("");
}

function readMarkdown(path: string) {
  const anchors = new Set<string>();
  const headingIds = new Set<string>();
  const links: { url: string; line: number }[] = [];
  function visit(node: Root | RootContent): void {
    if (node.type === "element") {
      const { tagName, properties } = node;
      const url = tagName === "a" ? properties.href : tagName === "img" ? properties.src : undefined;
      if (typeof url === "string") links.push({ url, line: node.position?.start.line ?? 1 });
      if (/^h[1-6]$/.test(tagName)) {
        const base = node.children.map(textContent).join("").trim().toLowerCase()
          .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "").replaceAll(" ", "-");
        let id = base;
        for (let suffix = 1; headingIds.has(id); suffix += 1) id = base + "-" + suffix;
        headingIds.add(id);
        anchors.add(id);
      }
    }
    if (node.type === "raw") {
      for (const match of node.value.matchAll(/<(?![!?])\w[^>]*?\s(?:id|name)\s*=\s*["']([^"']+)["']/gi)) {
        if (match[1]) anchors.add(match[1]);
      }
    }
    if (node.type === "root" || node.type === "element") node.children.forEach(visit);
  }
  // Reuse the app's Markdown parser so code samples and reference links follow Markdown syntax.
  Markdown({ children: readFileSync(path, "utf8"), remarkPlugins: [remarkGfm], rehypePlugins: [() => visit] });
  return { anchors, links };
}

export function checkDocsLinks(root: string): string[] {
  const files = [join(root, "README.md"), ...markdownFiles(join(root, "docs"))];
  const documents = new Map<string, ReturnType<typeof readMarkdown>>();
  const directories = new Map<string, Dirent[]>();
  const failures: string[] = [];

  function lookup(path: string) {
    const parts = relative(root, path).split(/[\\/]/);
    if (parts[0] === ".." || resolve(root, ...parts) !== path) return undefined;
    if (path === root) return "directory";
    let directory = root;
    for (const [index, part] of parts.entries()) {
      let entries = directories.get(directory);
      if (!entries) {
        entries = readdirSync(directory, { withFileTypes: true });
        directories.set(directory, entries);
      }
      const entry = entries.find(({ name }) => name === part);
      if (index === parts.length - 1) {
        return entry?.isDirectory() ? "directory" : entry?.isFile() ? "file" : undefined;
      }
      if (!entry?.isDirectory()) return undefined;
      directory = join(directory, part);
    }
  }
  function document(path: string) {
    let parsed = documents.get(path);
    if (!parsed) {
      parsed = readMarkdown(path);
      documents.set(path, parsed);
    }
    return parsed;
  }

  files.sort();
  for (const file of files) {
    for (const { url, line } of document(file).links) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) continue;
      const location = relative(root, file).replaceAll("\\", "/") + ":" + line;
      let path: string;
      let anchor: string;
      try {
        const [address = "", fragment = ""] = url.split(/#(.*)/s);
        path = decodeURIComponent(address.split("?")[0] ?? "");
        anchor = decodeURIComponent(fragment);
      } catch {
        failures.push(location + ": invalid URL encoding: " + url);
        continue;
      }
      const target = path.startsWith("/") ? resolve(root, "." + path) : path ? resolve(dirname(file), path) : file;
      const kind = lookup(target);
      if (!kind) {
        failures.push(location + ": missing local target: " + url);
        continue;
      }
      const targetDoc = kind === "directory" ? join(target, "README.md") : target;
      if (anchor && extname(targetDoc).toLowerCase() === ".md" &&
          (lookup(targetDoc) !== "file" || !document(targetDoc).anchors.has(anchor))) {
        failures.push(location + ": missing Markdown anchor: " + url);
      }
    }
  }
  return failures;
}

if (import.meta.main) {
  const failures = checkDocsLinks(resolve(import.meta.dirname, ".."));
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  } else {
    console.log("Local Markdown links OK: README.md and docs/");
  }
}
