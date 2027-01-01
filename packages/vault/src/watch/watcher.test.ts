import { EventEmitter } from "node:events";
import type { FSWatcher, WatchListener } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, vi } from "vitest";
import { vaultTopicSchema, type VaultTopic } from "@tino/core";
import { createFileVault } from "../create-file-vault.ts";
import { createWatcher } from "./watcher.ts";
import { vaultTest, sampleCourse, sampleSession } from "../testing/vault.test-data.ts";

const { watchFileEvents } = vi.hoisted(() => ({
  watchFileEvents: vi.fn<(root: string, options: { recursive: boolean }, listener: WatchListener<string>) => FSWatcher>(),
}));

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  watchFileEvents.mockImplementation((root, options, listener) => fs.watch(root, options, listener));
  return { ...fs, watch: watchFileEvents };
});

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

function collect(onCleanup: (close: () => void) => void, watch: (listener: (topics: VaultTopic[]) => void) => () => void): VaultTopic[][] {
  const calls: VaultTopic[][] = [];
  onCleanup(watch((topics) => calls.push(topics)));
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
  vaultTest("dispara [today] depois de writeToday, sem tópico para o temporário", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const calls = collect(roots.onCleanup, vault.watch);
    await vault.writeToday(sampleSession());
    await waitFor(() => calls.length > 0);
    await sleep(400);
    expect(calls).toEqual([["today"]]);
  });

  vaultTest("10 eventos em rajada dão no máximo 2 avisos", async (roots) => {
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

  vaultTest("agrupa tópicos diferentes da mesma rajada e enxerga subpastas", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const calls = collect(roots.onCleanup, vault.watch);
    await vault.writeCourse(sampleCourse());
    await vault.writeProgress({ version: 1, lessons: {} });
    await vault.appendConversation("2026-11-30", { at: "2026-11-30T10:00:00.000Z", role: "user", text: "oi" });
    await waitFor(() => calls.length > 0);
    await sleep(400);
    expect(new Set(calls.flat())).toEqual(new Set(["courses", "progress", "conversation"]));
  });

  vaultTest("avisa sobre edição externa e para depois de fechado", async (roots) => {
    const root = await roots.make();
    const calls: VaultTopic[][] = [];
    const close = createWatcher(root, (topics) => calls.push(topics));
    roots.onCleanup(close);
    await writeFile(join(root, "perfil.md"), "---\nupdatedAt: 2026-11-30\n---\n");
    await waitFor(() => calls.length > 0);
    expect(calls[0]).toEqual(["profile"]);

    close();
    calls.length = 0;
    await writeFile(join(root, "plano.md"), "---\n---\n");
    await sleep(500);
    expect(calls).toEqual([]);
  });

  vaultTest("avisa [routine] quando a rotina é gravada ou editada à mão", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const calls = collect(roots.onCleanup, vault.watch);
    await vault.writeRoutine({ version: 1, days: [], slack: 0, closedWeek: null }, null);
    await waitFor(() => calls.length > 0);
    await sleep(400);
    expect(calls).toEqual([["routine"]]);

    calls.length = 0;
    await writeFile(join(root, "rotina.json"), "{");
    await waitFor(() => calls.length > 0);
    expect(calls[0]).toEqual(["routine"]);
  });

  vaultTest("avisa [saved] quando um guardado é gravado em entrada/", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const calls = collect(roots.onCleanup, vault.watch);
    await vault.addSaved({ kind: "note", url: null, title: "Monads", savedAt: new Date().toISOString(), courseId: null, status: "open", resolvedAt: null, ref: null });
    await waitFor(() => calls.length > 0);
    expect(calls.flat()).toContain("saved");
  });

  vaultTest("em erro registra, reabre com espera crescente até o teto e para quando fechado", async (roots) => {
    const root = await roots.make();
    const opened: { watcher: FSWatcher; emit: WatchListener<string> }[] = [];
    let failOpen = false;
    const original = watchFileEvents.getMockImplementation();
    watchFileEvents.mockImplementation((_root, _options, listener) => {
      if (failOpen) throw new Error("pasta sumiu");
      const watcher = Object.assign(new EventEmitter(), { close: vi.fn(), ref: vi.fn(), unref: vi.fn() });
      opened.push({ watcher, emit: listener });
      return watcher;
    });
    const log = vi.fn();
    const calls: VaultTopic[][] = [];
    vi.useFakeTimers();
    try {
      const close = createWatcher(root, (topics) => calls.push(topics), log);
      opened[0]?.watcher.emit("error", new Error("EPERM"));
      expect(log).toHaveBeenCalledWith(expect.stringContaining("EPERM"));
      vi.advanceTimersByTime(999);
      expect(opened).toHaveLength(1);
      vi.advanceTimersByTime(1);
      expect(opened).toHaveLength(2);
      // O que mudou com o observador fechado não gerou evento: a reabertura avisa tudo.
      vi.advanceTimersByTime(200);
      expect(calls).toEqual([vaultTopicSchema.options]);
      opened[1]?.emit("change", "hoje.json");
      vi.advanceTimersByTime(200);
      expect(calls).toEqual([vaultTopicSchema.options, ["today"]]);

      // Falhas seguidas, inclusive ao abrir: 1, 2, 4, ... segundos, no máximo 60.
      failOpen = true;
      opened[1]?.watcher.emit("error", new Error("EPERM"));
      vi.advanceTimersByTime(200_000);
      const before = log.mock.calls.length;
      vi.advanceTimersByTime(60_000);
      expect(log.mock.calls.length).toBe(before + 1);

      failOpen = false;
      vi.advanceTimersByTime(60_000);
      expect(opened).toHaveLength(3);
      opened[2]?.watcher.emit("error", new Error("EPERM"));
      close();
      // Eventos da mesma leva podem chegar depois de fechado.
      opened[2]?.watcher.emit("error", new Error("EPERM"));
      opened[2]?.emit("change", "hoje.json");
      expect(vi.getTimerCount()).toBe(0);
      vi.advanceTimersByTime(600_000);
      expect(opened).toHaveLength(3);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
      watchFileEvents.mockImplementation(original!);
    }
  });

  vaultTest("pasta apagada de verdade não gira em laço, e o observador volta quando ela volta", async (roots) => {
    const root = join(await roots.make(), "dados");
    const original = watchFileEvents.getMockImplementation()!;
    let events = 0;
    let opened = 0;
    watchFileEvents.mockImplementation((path, options, listener) => {
      const watcher = original(path, options, (...args) => {
        events++;
        listener(...args);
      });
      opened++;
      return watcher;
    });
    const log = vi.fn();
    const calls: VaultTopic[][] = [];
    try {
      roots.onCleanup(createWatcher(root, (topics) => calls.push(topics), log));
      await rm(root, { recursive: true });
      // A segunda falha é a reabertura com a pasta ainda ausente: dá mais de 1 s para um laço aparecer.
      await waitFor(() => log.mock.calls.length >= 2, 10_000);
      expect(events).toBeLessThan(20);
      expect(opened).toBe(1);

      // A pasta volta já com arquivos, como numa restauração de backup: nenhum evento deles chega.
      const restored = `${root}-restaurada`;
      await mkdir(restored);
      await writeFile(join(restored, "perfil.md"), "---\nupdatedAt: 2026-11-30\n---\n");
      await rename(restored, root);
      await waitFor(() => opened === 2, 10_000);
      await waitFor(() => calls.length > 0);
      expect(calls[0]).toEqual(vaultTopicSchema.options);

      calls.length = 0;
      await writeFile(join(root, "plano.md"), "---\n---\n");
      await waitFor(() => calls.length > 0);
      expect(calls[0]).toEqual(["plan"]);
      expect(opened).toBe(2);
    } finally {
      watchFileEvents.mockImplementation(original);
    }
  }, 30_000);

  vaultTest("cria a pasta quando ela ainda não existe", async (roots) => {
    const parent = await roots.make();
    const root = join(parent, "ainda", "nao-existe");
    const calls: VaultTopic[][] = [];
    roots.onCleanup(createWatcher(root, (topics) => calls.push(topics)));
    await mkdir(join(root, "sessoes"), { recursive: true });
    await writeFile(join(root, "sessoes", "2026-11-29.json"), "{}");
    await waitFor(() => calls.length > 0);
    expect(calls.flat()).toContain("sessions");
  });
});
