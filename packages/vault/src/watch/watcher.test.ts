import { EventEmitter } from "node:events";
import type { FSWatcher, WatchListener } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VaultTopic } from "@tino/core";
import { createFileVault } from "../create-file-vault.ts";
import { createWatcher } from "./watcher.ts";
import { createTempRoots, sampleCourse, sampleSession } from "../testing/vault.test-data.ts";

const { watchFileEvents } = vi.hoisted(() => ({
  watchFileEvents: vi.fn<(root: string, options: { recursive: boolean }, listener: WatchListener<string>) => FSWatcher>(),
}));

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  watchFileEvents.mockImplementation((root, options, listener) => fs.watch(root, options, listener));
  return { ...fs, watch: watchFileEvents };
});

const roots = createTempRoots();
const closers: (() => void)[] = [];
afterEach(async () => {
  closers.splice(0).forEach((close) => close());
  await roots.cleanup();
});

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

function collect(watch: (listener: (topics: VaultTopic[]) => void) => () => void): VaultTopic[][] {
  const calls: VaultTopic[][] = [];
  closers.push(watch((topics) => calls.push(topics)));
  return calls;
}

async function waitFor(condition: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error("tempo esgotado esperando o observador");
    await sleep(25);
  }
}

describe("watcher", () => {
  it("dispara [today] depois de writeToday, sem tópico para o temporário", async () => {
    const vault = createFileVault({ root: await roots.make() });
    const calls = collect(vault.watch);
    await vault.writeToday(sampleSession());
    await waitFor(() => calls.length > 0);
    await sleep(400);
    expect(calls).toEqual([["today"]]);
  });

  it("10 escritas em rajada dão no máximo 2 avisos", async () => {
    const vault = createFileVault({ root: await roots.make() });
    let emitChange: WatchListener<string> = () => { throw new Error("watcher não foi aberto"); };
    watchFileEvents.mockImplementationOnce((_root, _options, listener) => {
      emitChange = listener;
      return Object.assign(new EventEmitter(), { close: vi.fn(), ref: vi.fn(), unref: vi.fn() });
    });

    const calls: VaultTopic[][] = [];
    vi.useFakeTimers();
    let close: (() => void) | undefined;
    try {
      close = vault.watch((topics) => calls.push(topics));
      // Um disco ocupado pode separar escritas reais por mais de 200 ms.
      // Entrega os eventos da rajada num relógio controlado pelo teste.
      for (let i = 0; i < 10; i++) {
        await vault.writeToday(sampleSession());
        emitChange("rename", "hoje.json");
        vi.advanceTimersByTime(50);
      }
      expect(calls).toEqual([]);
      vi.runAllTimers();
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.length).toBeLessThanOrEqual(2);
      expect(calls.flat().every((t) => t === "today")).toBe(true);
    } finally {
      close?.();
      vi.useRealTimers();
    }
  });

  it("agrupa tópicos diferentes da mesma rajada e enxerga subpastas", async () => {
    const vault = createFileVault({ root: await roots.make() });
    const calls = collect(vault.watch);
    await vault.writeCourse(sampleCourse());
    await vault.writeProgress({ version: 1, lessons: {} });
    await vault.appendConversation("2026-11-30", { at: "2026-11-30T10:00:00.000Z", role: "user", text: "oi" });
    await waitFor(() => calls.length > 0);
    await sleep(400);
    expect(new Set(calls.flat())).toEqual(new Set(["courses", "progress", "conversation"]));
  });

  it("avisa sobre edição externa e para depois de fechado", async () => {
    const root = await roots.make();
    const calls: VaultTopic[][] = [];
    const close = createWatcher(root, (topics) => calls.push(topics));
    await writeFile(join(root, "perfil.md"), "---\nupdatedAt: 2026-11-30\n---\n");
    await waitFor(() => calls.length > 0);
    expect(calls[0]).toEqual(["profile"]);

    close();
    calls.length = 0;
    await writeFile(join(root, "plano.md"), "---\n---\n");
    await sleep(500);
    expect(calls).toEqual([]);
  });

  it("avisa [saved] quando um guardado é gravado em entrada/", async () => {
    const vault = createFileVault({ root: await roots.make() });
    const calls = collect(vault.watch);
    await vault.addSaved({ kind: "note", url: null, title: "Monads", savedAt: new Date().toISOString(), courseId: null, status: "open", resolvedAt: null, ref: null });
    await waitFor(() => calls.length > 0);
    expect(calls.flat()).toContain("saved");
  });

  it("cria a pasta quando ela ainda não existe", async () => {
    const parent = await roots.make();
    const root = join(parent, "ainda", "nao-existe");
    const calls: VaultTopic[][] = [];
    closers.push(createWatcher(root, (topics) => calls.push(topics)));
    await mkdir(join(root, "sessoes"), { recursive: true });
    await writeFile(join(root, "sessoes", "2026-11-29.json"), "{}");
    await waitFor(() => calls.length > 0);
    expect(calls.flat()).toContain("sessions");
    await rm(root, { recursive: true, force: true });
  });
});
