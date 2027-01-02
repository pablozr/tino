import { readFileSync, writeFileSync } from "node:fs";
import type { Rectangle } from "electron";
import { z } from "zod";

const stateSchema = z.object({
  x: z.int32(),
  y: z.int32(),
  width: z.int32().positive(),
  height: z.int32().positive(),
  maximized: z.boolean(),
});

export function readWindowState(file: string, areas: Rectangle[], primary: Rectangle) {
  let saved: z.infer<typeof stateSchema> | undefined;
  try {
    saved = stateSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    // Primeiro uso ou arquivo ilegível: abrir no monitor principal.
  }
  const area = saved && areas.find(({ x, y, width, height }) => {
    const centerX = saved.x + saved.width / 2;
    const centerY = saved.y + saved.height / 2;
    return centerX >= x && centerX < x + width && centerY >= y && centerY < y + height;
  });
  const target = area ?? primary;
  const minWidth = Math.min(1024, target.width);
  const minHeight = Math.min(700, target.height);
  const width = Math.max(minWidth, Math.min(saved?.width ?? 1280, target.width));
  const height = Math.max(minHeight, Math.min(saved?.height ?? 800, target.height));
  const x = area && saved ? saved.x : target.x + Math.floor((target.width - width) / 2);
  const y = area && saved ? saved.y : target.y + Math.floor((target.height - height) / 2);
  return {
    maximized: saved?.maximized ?? false,
    bounds: {
      x: Math.max(target.x, Math.min(x, target.x + target.width - width)),
      y: Math.max(target.y, Math.min(y, target.y + target.height - height)),
      width, height, minWidth, minHeight,
    },
  };
}

export function saveWindowState(file: string, bounds: Rectangle, maximized: boolean): void {
  try {
    writeFileSync(file, JSON.stringify(stateSchema.parse({ ...bounds, maximized })));
  } catch {
    // Uma falha ao salvar a preferência não deve impedir a saída.
  }
}
