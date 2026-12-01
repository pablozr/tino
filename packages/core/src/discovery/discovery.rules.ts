import type { DiscoveryEntry } from "./discovery.types.ts";

export function slugify(text: string, fallback = "descoberta"): string {
  const slug = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug === "" ? fallback : slug;
}

export function discoveryFileName(entry: Pick<DiscoveryEntry, "date" | "topic">): string {
  return `${entry.date}-${slugify(entry.topic)}`;
}
