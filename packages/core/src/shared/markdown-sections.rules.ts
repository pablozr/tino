const FENCE = /^\s{0,3}(```|~~~)/;

function eachLine(text: string, visit: (line: string, inFence: boolean) => void): void {
  let fence: string | null = null;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const marker = FENCE.exec(line)?.[1] ?? null;
    if (fence === null) {
      visit(line, false);
      if (marker) fence = marker;
    } else {
      visit(line, true);
      if (marker === fence) fence = null;
    }
  }
}

export function splitH2Sections(body: string): { heading: string; content: string }[] {
  const sections: { heading: string; lines: string[] }[] = [];
  eachLine(body, (line, inFence) => {
    const heading = inFence ? null : /^## +(.+?) *#*\s*$/.exec(line)?.[1];
    if (heading) sections.push({ heading, lines: [] });
    else sections.at(-1)?.lines.push(line);
  });
  return sections.map((s) => ({ heading: s.heading, content: s.lines.join("\n").trim() }));
}

export function listH3(content: string): string[] {
  const titles: string[] = [];
  eachLine(content, (line, inFence) => {
    const title = inFence ? null : /^### +(.+?) *#*\s*$/.exec(line)?.[1];
    if (title) titles.push(title);
  });
  return titles;
}
