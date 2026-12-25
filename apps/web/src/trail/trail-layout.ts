import type { Language, Trail, TrailNode, TrailUnit } from "@tino/core";
import { trailMessages } from "./messages.ts";

const WIDTH = 360;
const RADIUS = 28;
const BAND_HEIGHT = 56;
const FIRST_ROW = 58;
const ROW_GAP = 128;
/** Fileira de dois ou três: o rótulo fica embaixo do nó e pede mais espaço até a próxima. */
const LABEL_BELOW = 34;
const BALLOON_GAP = 48;
const UNIT_TAIL = 64;
/** O nó sozinho alterna de lado, e o rótulo ocupa o lado livre: a fita nunca passa por cima do texto. */
const ZIGZAG = [116, 244];
const PAIR = [115, 245];
const TRIPLE = [80, 180, 280];
const CHAR_WIDTH = 6.4;
const BAND_TITLE_CHARS = 36;

/** Quebra o texto em até `maxLines` linhas de `maxChars` letras, com reticências no que sobrar. */
export function fitLines(text: string, maxChars: number, maxLines: number): string[] {
  const lines: string[] = [];
  let rest = text.trim();
  while (rest.length > 0 && lines.length < maxLines) {
    if (rest.length <= maxChars) {
      lines.push(rest);
      rest = "";
      break;
    }
    const cut = rest.lastIndexOf(" ", maxChars);
    const end = cut > 0 ? cut : maxChars;
    lines.push(rest.slice(0, end));
    rest = rest.slice(end).trim();
  }
  if (rest.length > 0) {
    const last = lines.pop() ?? "";
    lines.push(`${last.slice(0, maxChars - 1).trimEnd()}…`);
  }
  return lines;
}

function localDepths(unit: TrailUnit): Map<string, number> {
  const ids = new Set(unit.nodes.map((node) => node.id));
  const depths = new Map<string, number>();
  for (const node of unit.nodes) {
    const inside = node.requires.filter((id) => ids.has(id) && depths.has(id));
    depths.set(node.id, inside.length === 0 ? 0 : 1 + Math.max(...inside.map((id) => depths.get(id) ?? 0)));
  }
  return depths;
}

function rowsOf(unit: TrailUnit): TrailNode[][] {
  const depths = localDepths(unit);
  const rows: TrailNode[][] = [];
  const levels = Math.max(...depths.values());
  for (let level = 0; level <= levels; level++) {
    const nodes = unit.nodes.filter((node) => depths.get(node.id) === level);
    for (let i = 0; i < nodes.length; i += 3) rows.push(nodes.slice(i, i + 3));
  }
  return rows;
}

export function layoutTrail(trail: Trail, language: Language = "pt") {
  const bands: {
    lessonId: string;
    index: number;
    title: string;
    shortTitle: string;
    y: number;
    tone: "firm" | "next" | "neutral";
    firmCount: number;
    total: number;
  }[] = [];
  const nodes: { node: TrailNode; unit: TrailUnit; x: number; y: number; isNext: boolean; label: string; lines: string[]; row: number; side: "left" | "right" | "below" }[] = [];
  let cursor = 14;

  trail.units.forEach((unit, index) => {
    const bandY = cursor;
    const hasNext = trail.next?.lessonId === unit.lessonId;
    const firmCount = unit.nodes.filter((node) => node.state === "firme").length;
    bands.push({
      lessonId: unit.lessonId,
      index,
      title: unit.title,
      shortTitle: fitLines(unit.title, BAND_TITLE_CHARS, 1)[0] ?? "",
      y: bandY,
      tone: firmCount === unit.nodes.length ? "firm" : hasNext ? "next" : "neutral",
      firmCount,
      total: unit.nodes.length,
    });
    let y = bandY + BAND_HEIGHT + FIRST_ROW;
    let singles = 0;
    const rows = rowsOf(unit);
    rows.forEach((row, rowIndex) => {
      const carriesNext = row.some((node) => hasNext && node.id === trail.next?.nodeId);
      if (rowIndex > 0) y += ROW_GAP + ((rows[rowIndex - 1]?.length ?? 1) > 1 ? LABEL_BELOW : 0);
      if (carriesNext) y += BALLOON_GAP;
      const slot = row.length === 1 ? 176 : row.length === 2 ? 130 : 100;
      const xs = row.length === 1 ? [ZIGZAG[singles++ % ZIGZAG.length] ?? 116] : row.length === 2 ? PAIR : TRIPLE;
      row.forEach((node, i) => {
        const label = node.state === "fragil" ? `${node.label} · ${trailMessages[language].reviewSuffix}` : node.label;
        const lines = fitLines(label, Math.floor((slot - 8) / CHAR_WIDTH), 2);
        const x = xs[i] ?? 180;
        const side = row.length > 1 ? "below" : x < WIDTH / 2 ? "right" : "left";
        nodes.push({ node, unit, x, y, isNext: carriesNext && node.id === trail.next?.nodeId, label, lines, row: rowIndex, side });
      });
    });
    cursor = y + UNIT_TAIL + ((rows.at(-1)?.length ?? 1) > 1 ? LABEL_BELOW : 0);
  });

  const byId = new Map(nodes.map((n) => [n.node.id, n]));
  const edges: { key: string; d: string; kind: "locked" | "firm" | "open" | "muted" }[] = [];
  for (const target of nodes) {
    for (const required of target.node.requires) {
      const source = byId.get(required);
      // Só fileiras vizinhas da mesma unidade: linha mais longa atravessaria outros nós.
      if (!source || source.unit !== target.unit || target.row !== source.row + 1) continue;
      const start = source.y + (source.side === "below" ? 46 + source.lines.length * 14 : RADIUS);
      const mid = (start + target.y) / 2;
      const open = target.node.state === "liberado" || target.node.state === "andamento" || target.isNext;
      edges.push({
        key: `${source.node.id}>${target.node.id}`,
        d: `M${source.x} ${start}C${source.x} ${mid} ${target.x} ${mid} ${target.x} ${target.y - RADIUS}`,
        kind: target.node.state === "trancado" ? "locked" : source.node.state === "firme" ? "firm" : open ? "open" : "muted",
      });
    }
  }

  return { width: WIDTH, height: cursor, bands, nodes, edges };
}
