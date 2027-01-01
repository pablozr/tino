import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import * as fs from "node:fs/promises";
import { chmod, link, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { emptyProgress } from "@tino/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { createBackups } from "./backup.ts";

// Só para simular disco cheio e arquivo travado; o resto é o disco de verdade, em pasta temporária.
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return { ...real, readFile: vi.fn(real.readFile), copyFile: vi.fn(real.copyFile), rename: vi.fn(real.rename), open: vi.fn(real.open), rm: vi.fn(real.rm) };
});

let base = "";
let root = "";
let dir = "";
let clock = new Date(2027, 0, 1, 10, 0, 0);
const logs: string[] = [];

beforeEach(async () => {
  // O cofre usa o caminho real; no CI do Windows a pasta temporária vem com nome curto (RUNNER~1) e os mocks não a reconheceriam.
  base = await mkdtemp(join(await realpath(tmpdir()), "tino-backup-"));
  root = join(base, "estudos");
  dir = join(base, "backups");
  clock = new Date(2027, 0, 1, 10, 0, 0);
  logs.length = 0;
  await mkdir(root);
});
afterEach(async () => {
  vi.mocked(fs.copyFile).mockClear();
  vi.mocked(fs.rename).mockClear();
  await rm(base, { recursive: true, force: true });
});

const backups = () => createBackups({ root, dir, now: () => clock, log: (message) => logs.push(message) });
const put = async (path: string, text: string) => {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
};
const read = (path: string) => readFile(join(root, path), "utf8");
const ids = async () => (await backups().list()).map((backup) => backup.id);
const nextDay = () => { clock = new Date(clock.getFullYear(), clock.getMonth(), clock.getDate() + 1, 10); };
const fail = (code: string) => Object.assign(new Error(code), { code });

describe("cópia diária", () => {
  it("copia a pasta uma vez por dia, sem temporários", async () => {
    await put("perfil.md", "um");
    await put("cursos/a/COURSE.md", "curso");
    await put("hoje.json.tmp-abc", "lixo");
    await backups().ensureDaily();
    await put("perfil.md", "dois");
    await backups().ensureDaily();

    expect(await backups().list()).toEqual([{ id: "2027-01-01", kind: "daily", date: "2027-01-01", time: null, files: 2 }]);
    expect(await readFile(join(dir, "2027-01-01", "perfil.md"), "utf8")).toBe("um");
    expect(await readdir(dir)).toEqual(["2027-01-01"]);
  });

  it("não copia pasta vazia nem ausente", async () => {
    await backups().ensureDaily();
    await rm(root, { recursive: true });
    await backups().ensureDaily();
    expect(await ids()).toEqual([]);
    expect(backups().error()).toBeNull();
  });

  it("cópia que falha no meio não aparece, vira erro e a sobra é limpa", async () => {
    await put("a.md", "a");
    await put("b.md", "b");
    const service = backups();
    vi.mocked(fs.copyFile).mockRejectedValueOnce(fail("ENOSPC"));
    await service.ensureDaily();
    expect(service.error()).toBe("disk_full");
    expect(await ids()).toEqual([]);
    expect(logs.join()).toContain("ENOSPC");

    await service.ensureDaily();
    expect(service.error()).toBeNull();
    expect(await readdir(dir)).toEqual(["2027-01-01"]);
  });

  it("limpa a sobra antiga, mas não a cópia que outra instância está montando", async () => {
    await put("a.md", "a");
    await mkdir(join(dir, ".tmp-0123456789ab"), { recursive: true });
    await mkdir(join(dir, ".tmp-ba9876543210"));
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);
    await utimes(join(dir, ".tmp-ba9876543210"), twoDaysAgo, twoDaysAgo);
    await backups().ensureDaily();
    expect((await readdir(dir)).sort()).toEqual([".tmp-0123456789ab", "2027-01-01"]);
  });

  it.each([
    ["sumiu", (file: string) => rm(file)],
    ["ficou pela metade", (file: string) => writeFile(file, "")],
  ])("cópia em que um arquivo %s não passa por boa", async (_what, damage) => {
    await put("a.md", "a");
    await put("b.md", "b");
    const real = (await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises")).copyFile;
    let first = "";
    vi.mocked(fs.copyFile).mockImplementation(async (from, to) => {
      await real(from, to);
      if (first) await damage(first);
      else first = String(to);
    });
    const service = backups();
    await service.ensureDaily();
    vi.mocked(fs.copyFile).mockImplementation(real);
    expect(await ids()).toEqual([]);
    expect(service.error()).toBe("unknown");
    expect(logs.join()).toContain("a.md");
  });

  it("leva cada arquivo ao disco antes de a cópia aparecer, inclusive o somente leitura", async () => {
    await put("a.md", "a");
    await put("b.md", "b");
    await chmod(join(root, "b.md"), 0o444);
    const steps: string[] = [];
    const real = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    vi.mocked(fs.open).mockImplementation(async (...args) => {
      const handle = await real.open(...args);
      const sync = handle.sync.bind(handle);
      handle.sync = async () => {
        await sync();
        steps.push(basename(String(args[0])));
      };
      return handle;
    });
    vi.mocked(fs.rename).mockImplementationOnce(async (from, to) => {
      steps.push("pronta");
      await real.rename(from, to);
    });
    await backups().ensureDaily();
    vi.mocked(fs.open).mockImplementation(real.open);
    expect(steps.slice(0, 2).sort()).toEqual(["a.md", "b.md"]);
    expect(steps.slice(2)).toEqual(["pronta"]);
    expect(await ids()).toEqual(["2027-01-01"]);
  });

  it("não segue junction dentro dos estudos", async () => {
    const outside = join(base, "fora");
    await mkdir(outside);
    await writeFile(join(outside, "segredo.md"), "x");
    await put("perfil.md", "um");
    await symlink(outside, join(root, "atalho"), "junction");
    await backups().ensureDaily();
    expect(existsSync(join(dir, "2027-01-01", "atalho"))).toBe(false);
  });

  it("recusa pasta de backups dentro dos estudos", async () => {
    await put("perfil.md", "um");
    dir = join(root, "backups");
    const service = backups();
    await service.ensureDaily();
    expect(service.error()).toBe("unknown");
    expect(existsSync(dir)).toBe(false);
  });
});

describe("rotação", { timeout: 60_000 }, () => {
  const daily = async (days: number) => {
    for (let day = 0; day < days; day++) {
      await backups().ensureDaily();
      nextDay();
    }
  };

  it("mantém 7 diárias e 4 semanais e não toca em nomes que não criou", async () => {
    await put("perfil.md", "um");
    await mkdir(join(dir, "2020-01-01 minha"), { recursive: true });
    const outside = join(base, "fora");
    await mkdir(outside);
    await writeFile(join(outside, "fica.md"), "x");
    await symlink(outside, join(dir, "2020-01-02"), "junction");
    await daily(60);

    // 60 dias a partir de 2027-01-01: as 7 últimas e o domingo de cada uma das 4 semanas anteriores.
    expect(await ids()).toEqual([
      "2027-03-01", "2027-02-28", "2027-02-27", "2027-02-26", "2027-02-25", "2027-02-24", "2027-02-23",
      "2027-02-21", "2027-02-14", "2027-02-07", "2027-01-31",
    ]);
    expect(await readdir(dir)).toEqual(expect.arrayContaining(["2020-01-01 minha", "2020-01-02"]));
    expect(existsSync(join(outside, "fica.md"))).toBe(true);
  });

  it("relógio que volta não faz a rotação apagar as cópias que acabaram de ser feitas", async () => {
    await put("perfil.md", "um");
    clock = new Date(2027, 5, 1, 10);
    await daily(60);
    clock = new Date(2027, 0, 1, 10);
    await daily(3);
    expect(await ids()).toEqual(expect.arrayContaining(["2027-01-01", "2027-01-02", "2027-01-03"]));
  });

  it("cópia feita com o relógio adiantado não toma o lugar da cópia do dia quando ele chega", async () => {
    for (const text of ["adiantada", "adiantada de novo"]) {
      clock = new Date(2027, 0, 3, 10);
      await put("perfil.md", text);
      await backups().ensureDaily();
      clock = new Date(2027, 0, 1, 10);
      await backups().ensureDaily();
    }
    clock = new Date(2027, 0, 3, 10);
    await put("perfil.md", "o dia de verdade");
    await backups().ensureDaily();

    expect(await ids()).toEqual(["2027-01-03-adiantada-2", "2027-01-03-adiantada-1", "2027-01-03", "2027-01-01"]);
    expect(await readFile(join(dir, "2027-01-03", "perfil.md"), "utf8")).toBe("o dia de verdade");
    expect(await backups().restore("2027-01-03-adiantada-1")).toBe(true);
    expect(await read("perfil.md")).toBe("adiantada");
  });

  it("relógio que volta anos e depois é acertado não faz perder as semanais", async () => {
    await put("perfil.md", "um");
    await daily(40);
    const back = clock;
    const weekly = (await ids()).slice(7);
    clock = new Date(2020, 0, 1, 10);
    await backups().ensureDaily();
    clock = back;
    await daily(8);
    expect((await ids()).map((id) => id.slice(0, 10))).toEqual(expect.arrayContaining(weekly.slice(0, 3)));
  });

  it.each([
    ["não deixa renomear", "rename"],
    ["deixa apagar só uma parte", "rm"],
  ] as const)("cópia velha em uso que %s: não sobra pela metade na lista nem vira falha da cópia de hoje", async (_what, step) => {
    await put("a.md", "a");
    await put("b.md", "b");
    await daily(14);
    const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    if (step === "rename") {
      vi.mocked(fs.rename).mockImplementation((from, to) => (/\d{4}-\d{2}-\d{2}$/.test(String(from)) ? Promise.reject(fail("EPERM")) : actual.rename(from, to)));
    } else {
      vi.mocked(fs.rm).mockImplementation(async (path, options) => {
        if (!existsSync(join(String(path), "a.md"))) return actual.rm(path, options);
        await actual.rm(join(String(path), "a.md"));
        throw fail("EBUSY");
      });
    }
    const service = backups();
    const today = clock.getDate();
    await service.ensureDaily();
    vi.mocked(fs.rename).mockImplementation(actual.rename);
    vi.mocked(fs.rm).mockImplementation(actual.rm);

    expect(service.error()).toBeNull();
    expect(logs.join()).toMatch(/EPERM|EBUSY/);
    const list = await service.list();
    expect(list[0]!.id).toBe(`2027-01-${today}`);
    expect(list.map((backup) => backup.files)).toEqual(list.map(() => 2));
  });

  it("sobra antiga que não sai não impede a cópia de hoje", async () => {
    await put("a.md", "a");
    const left = join(dir, ".tmp-ba9876543210");
    await mkdir(left, { recursive: true });
    await utimes(left, new Date(0), new Date(0));
    const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    vi.mocked(fs.rm).mockImplementation((path, options) => (String(path) === left ? Promise.reject(fail("EBUSY")) : actual.rm(path, options)));
    await backups().ensureDaily();
    vi.mocked(fs.rm).mockImplementation(actual.rm);
    expect(await ids()).toEqual(["2027-01-01"]);
  });

  it("pasta que encolheu muito não descarta as cópias cheias", async () => {
    for (let n = 0; n < 6; n++) await put(`cursos/c/${n}.md`, "conteúdo de aula");
    await daily(3);
    await rm(join(root, "cursos"), { recursive: true });
    await put("perfil.md", "sobrou");
    await daily(60);

    const list = await backups().list();
    expect(list.filter((backup) => backup.files === 6).map((backup) => backup.id)).toEqual(["2027-01-03", "2027-01-02", "2027-01-01"]);
    // As cópias pequenas continuam em rotação: a pasta não cresce para sempre.
    expect(list.filter((backup) => backup.files === 1).length).toBe(11);
  });
});

describe("restauração", { timeout: 60_000 }, () => {
  const arrange = async () => {
    await put("perfil.md", "bom");
    await put("cursos/a/01.md", "aula");
    await backups().ensureDaily();
    await put("perfil.md", "estragado");
    await rm(join(root, "cursos"), { recursive: true });
    await put("novo.md", "criado depois");
  };

  it("volta o conteúdo, guarda o estado de antes e não apaga arquivo novo", async () => {
    await arrange();
    expect(await backups().restore("2027-01-01")).toBe(true);

    expect([await read("perfil.md"), await read("cursos/a/01.md"), await read("novo.md")]).toEqual(["bom", "aula", "criado depois"]);
    const before = (await backups().list()).find((backup) => backup.kind === "pre_restore");
    expect(before).toMatchObject({ id: "antes-de-restaurar-2027-01-01-100000-000", time: "10:00", files: 2 });
    expect(await backups().restore(before!.id)).toBe(true);
    expect(await read("perfil.md")).toBe("estragado");
  });

  it("devolve false para cópia que não existe", async () => {
    expect(await backups().restore("2026-05-05")).toBe(false);
  });

  it("sem conseguir guardar o estado atual, não muda nada", async () => {
    await arrange();
    vi.mocked(fs.copyFile).mockRejectedValueOnce(fail("ENOSPC"));
    await expect(backups().restore("2027-01-01")).rejects.toThrow("ENOSPC");
    expect(await read("perfil.md")).toBe("estragado");
    expect(await ids()).toEqual(["2027-01-01"]);
  });

  it("falha no meio deixa os dois estados em cópias e nenhum temporário nos estudos", async () => {
    await arrange();
    const real = (await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises")).rename;
    let intoStudies = 0;
    vi.mocked(fs.rename).mockImplementation(async (from, to) => {
      if (String(to).startsWith(root) && ++intoStudies === 2) throw fail("EACCES");
      return real(from, to);
    });
    await expect(backups().restore("2027-01-01")).rejects.toThrow("EACCES");
    vi.mocked(fs.rename).mockImplementation(real);

    expect(await ids()).toEqual(["antes-de-restaurar-2027-01-01-100000-000", "2027-01-01"]);
    expect(await readFile(join(dir, "antes-de-restaurar-2027-01-01-100000-000", "perfil.md"), "utf8")).toBe("estragado");
    const left = await readdir(root, { recursive: true });
    expect(left.filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  /** Restaura uma cópia, a do dia 1 se nenhuma for dita, depois de gravar `text`; a cópia "antes de restaurar" guarda esse texto. */
  const restoreOver = async (text: string, copy = "2027-01-01") => {
    await put("perfil.md", text);
    expect(await backups().restore(copy)).toBe(true);
  };
  const savedTexts = async () => {
    const saved = (await backups().list()).filter((backup) => backup.kind === "pre_restore");
    return Promise.all(saved.map((backup) => readFile(join(dir, backup.id, "perfil.md"), "utf8")));
  };

  it("muitas restaurações seguidas não apagam o trabalho do dia", async () => {
    await arrange();
    for (let n = 0; n < 8; n++) {
      clock = new Date(2027, 0, 1, 11, n);
      await restoreOver(n === 0 ? "o trabalho do dia" : `tentativa ${n}`);
    }
    expect(await savedTexts()).toContain("o trabalho do dia");
  });

  it("das cópias com mais de 7 dias ficam as 5 mais recentes", async () => {
    await arrange();
    for (let n = 0; n < 7; n++) {
      clock = new Date(2027, 0, 1, 11, n);
      await restoreOver(`antigo ${n}`);
    }
    for (let day = 2; day <= 8; day++) {
      clock = new Date(2027, 0, day, 10);
      await backups().ensureDaily();
    }
    await restoreOver("sétimo dia", "2027-01-08");
    expect(await savedTexts()).toHaveLength(8);
    clock = new Date(2027, 0, 9, 10);
    await backups().ensureDaily();
    await restoreOver("oitavo dia", "2027-01-08");
    expect(await savedTexts()).toEqual(["oitavo dia", "sétimo dia", "antigo 6", "antigo 5", "antigo 4", "antigo 3", "antigo 2"]);
  });

  it("relógio um ano adiantado não apaga as cópias de hoje", async () => {
    await arrange();
    for (let n = 0; n < 7; n++) {
      clock = new Date(2027, 0, 1, 11, n);
      await restoreOver(`hoje ${n}`);
    }
    clock = new Date(2028, 0, 1, 12);
    await backups().ensureDaily();
    await restoreOver("com o relógio errado");
    expect(await savedTexts()).toHaveLength(8);
  });

  it("arquivo igual ao da cópia não impede a restauração por ter link físico", async () => {
    await arrange();
    await put("perfil.md", "bom");
    await link(join(root, "perfil.md"), join(base, "outro-nome.md"));
    expect(await backups().restore("2027-01-01")).toBe(true);
    expect(await read("cursos/a/01.md")).toBe("aula");
  });

  it("não grava por cima de arquivo com link físico e diz que o motivo é esse", async () => {
    await arrange();
    await link(join(root, "perfil.md"), join(base, "outro-nome.md"));
    await expect(backups().restore("2027-01-01")).rejects.toMatchObject({ file: "perfil.md", partial: false, reason: "link" });
    expect(await readFile(join(base, "outro-nome.md"), "utf8")).toBe("estragado");
    expect(await read("perfil.md")).toBe("estragado");
  });

  it("relógio que volta não apaga a cópia recém-feita", async () => {
    await arrange();
    for (let n = 0; n < 6; n++) {
      clock = new Date(2027, 5, 1, 11, n);
      await restoreOver(`no futuro ${n}`);
    }
    clock = new Date(2027, 0, 1, 12);
    await restoreOver("depois de acertar o relógio");
    expect(await savedTexts()).toEqual(expect.arrayContaining(["depois de acertar o relógio", "no futuro 0"]));
  });
});

describe("o que acontece nos estudos durante a restauração", { timeout: 60_000 }, () => {
  const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const realRename = async () => (await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises")).rename;

  it("uma mensagem da conversa fica nos estudos ou na cópia de antes", async () => {
    const entry = (text: string) => ({ at: "2027-01-01T10:00:00.000Z", role: "user" as const, text });
    const vault = createFileVault({ root });
    await vault.appendConversation("2027-01-01", entry("cedo"));
    await backups().ensureDaily();
    await vault.appendConversation("2027-01-01", entry("antes"));

    const real = await realRename();
    let sent: Promise<void> | undefined;
    vi.mocked(fs.rename).mockImplementation(async (from, to) => {
      if (String(to).endsWith("2027-01-01.jsonl")) {
        sent = vault.appendConversation("2027-01-01", entry("durante"));
        await Promise.race([sent, pause(200)]);
      }
      return real(from, to);
    });
    await backups().restore("2027-01-01");
    vi.mocked(fs.rename).mockImplementation(real);
    await sent;

    const preId = (await ids())[0]!;
    const everywhere = (await read("conversas/2027-01-01.jsonl")) + (await readFile(join(dir, preId, "conversas", "2027-01-01.jsonl"), "utf8"));
    expect(everywhere).toContain("antes");
    expect(everywhere).toContain("durante");
  });

  it("uma leitura que achou o arquivo quebrado não tira do lugar o que acabou de voltar", async () => {
    const good = JSON.stringify(emptyProgress());
    await put("progresso.json", good);
    await backups().ensureDaily();
    await put("progresso.json", "{quebrado");

    const vault = createFileVault({ root });
    const real = await realRename();
    let reading: Promise<unknown> | undefined;
    let restored = () => {};
    const swapped = new Promise<void>((done) => { restored = done; });
    vi.mocked(fs.rename).mockImplementation(async (from, to) => {
      if (String(to).includes(".invalid-")) await swapped;
      if (!String(to).endsWith("progresso.json")) return real(from, to);
      reading = vault.readProgress();
      await pause(200);
      await real(from, to);
      restored();
    });
    await backups().restore("2027-01-01");
    await reading;
    vi.mocked(fs.rename).mockImplementation(real);
    expect(await read("progresso.json")).toBe(good);
  });
});

describe("restauração que não terminou", { timeout: 60_000 }, () => {
  const preIds = async () => (await ids()).filter((id) => id.startsWith("antes-"));
  const marker = () => join(dir, "restauracao.json");
  const stopped = () => join(dir, "restauracao-parada");
  const temps = async () => (await readdir(root, { recursive: true })).filter((name) => name.includes(".tmp-"));

  const arrange = async () => {
    for (const name of ["a", "b", "c", "d"]) await put(`cursos/x/${name}.md`, `${name} da cópia`);
    await backups().ensureDaily();
    for (const name of ["a", "b", "c", "d"]) await put(`cursos/x/${name}.md`, `${name} de hoje`);
  };
  const lessons = () => Promise.all(["a", "b", "c", "d"].map((name) => read(`cursos/x/${name}.md`)));
  const RESTORED = ["a da cópia", "b da cópia", "c da cópia", "d da cópia"];

  /** Restaura em outro processo e o mata, sem chance de limpeza, quando vai trocar o terceiro arquivo. */
  const killMidway = async () => {
    const script = `
      import fsp from "node:fs/promises";
      import { syncBuiltinESMExports } from "node:module";
      const [root, dir, service] = process.argv.slice(1);
      const real = fsp.rename;
      let swaps = 0;
      fsp.rename = async (from, to) => {
        if (String(to).startsWith(root) && ++swaps === 3) {
          process.stdout.write("no meio");
          await new Promise(() => setInterval(() => {}, 1000));
        }
        return real(from, to);
      };
      syncBuiltinESMExports();
      const { createBackups } = await import(service);
      await createBackups({ root, dir, now: () => new Date(2027, 0, 1, 11), log: console.error }).restore("2027-01-01");
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", script, root, dir, new URL("./backup.ts", import.meta.url).href], { stdio: ["ignore", "pipe", "inherit"] });
    const exit = once(child, "exit");
    const [text] = await Promise.race([once(child.stdout, "data"), exit]);
    expect(String(text)).toBe("no meio");
    child.kill("SIGKILL");
    await exit;
  };

  const real = () => vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");

  /** O arquivo aceita gravação, mas não troca: a falha só aparece com a restauração já no meio. */
  const withLocked = async <T>(name: string, run: () => Promise<T>, onLock = () => {}): Promise<T> => {
    const { rename } = await real();
    vi.mocked(fs.rename).mockImplementation(async (from, to) => {
      if (String(to) !== join(root, "cursos", "x", `${name}.md`)) return rename(from, to);
      onLock();
      throw fail("EACCES");
    });
    try {
      return await run();
    } finally {
      vi.mocked(fs.rename).mockImplementation(rename);
    }
  };

  /** Falha com o processo vivo: a pessoa recebe o erro. */
  const failMidway = async (name = "b", onLock = () => {}) => {
    const service = backups();
    await withLocked(name, () => expect(service.restore("2027-01-01")).rejects.toMatchObject({ file: `cursos/x/${name}.md`, partial: true }), onLock);
    return service;
  };

  /** Recusa abrir os arquivos que `refused` escolhe, enquanto `run` roda. */
  const withRefusedOpen = async (code: string, refused: (path: string) => boolean, run: () => Promise<unknown>) => {
    const { open } = await real();
    vi.mocked(fs.open).mockImplementation((...args) => (refused(String(args[0])) ? Promise.reject(fail(code)) : open(...args)));
    try {
      await run();
    } finally {
      vi.mocked(fs.open).mockImplementation(open);
    }
  };

  it("processo morto no meio: a próxima abertura conclui e limpa só os temporários dela", async () => {
    await arrange();
    await killMidway();
    expect(new Set((await lessons()).map((text) => text.slice(2)))).toEqual(new Set(["da cópia", "de hoje"]));
    expect(await temps()).toHaveLength(2);
    await put("cursos/x/outro.md.tmp-0123456789ab", "de outra gravação");
    await put("cursos/x/c.md", "editado com o Tino fechado");

    const service = backups();
    await service.finishInterrupted();
    expect(await lessons()).toEqual(RESTORED);
    expect(await temps()).toEqual([join("cursos", "x", "outro.md.tmp-0123456789ab")]);
    expect(existsSync(marker())).toBe(false);
    expect(service.interrupted()).toBe(false);

    const saved = await Promise.all((await preIds()).map((id) => readFile(join(dir, id, "cursos", "x", "c.md"), "utf8")));
    expect(saved.sort()).toEqual(["c de hoje", "editado com o Tino fechado"]);
  });

  it("depois de uma falha avisada, só conclui quando a pessoa pede", async () => {
    await arrange();
    expect((await failMidway()).interrupted()).toBe(true);
    await put("cursos/x/a.md", "estudei depois do aviso");

    const reopened = backups();
    await reopened.finishInterrupted();
    expect(reopened.interrupted()).toBe(true);
    expect(await read("cursos/x/a.md")).toBe("estudei depois do aviso");
    expect(await preIds()).toHaveLength(1);

    clock = new Date(2027, 0, 1, 12);
    await reopened.restore("2027-01-01");
    expect(reopened.interrupted()).toBe(false);
    expect(await lessons()).toEqual(RESTORED);
    expect(await readFile(join(dir, (await preIds())[0]!, "cursos", "x", "a.md"), "utf8")).toBe("estudei depois do aviso");
  });

  it("sem como concluir, avisa, não apaga nada e não tenta de novo a cada abertura", async () => {
    await arrange();
    await killMidway();
    await chmod(join(root, "cursos", "x", "d.md"), 0o444);
    const before = await lessons();
    for (let opening = 0; opening < 2; opening++) {
      const service = backups();
      await service.finishInterrupted();
      expect(service.interrupted()).toBe(true);
      expect(await lessons()).toEqual(before);
      expect(await preIds()).toHaveLength(1);
    }
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain("cursos/x/d.md");
    await chmod(join(root, "cursos", "x", "d.md"), 0o666);
  });

  it.each([
    ["a cópia sumiu", () => rm(join(dir, "2027-01-01"), { recursive: true })],
    ["o marcador está ilegível", () => writeFile(marker(), "{")],
  ])("quando %s, avisa e deixa os estudos como estão", async (_what, damage) => {
    await arrange();
    await killMidway();
    await damage();
    const before = await lessons();
    const service = backups();
    await service.finishInterrupted();
    expect(service.interrupted()).toBe(true);
    expect(await lessons()).toEqual(before);
    // Restaurar qualquer cópia resolve, mesmo com o marcador estragado.
    clock = new Date(2027, 0, 1, 12);
    expect(await service.restore((await preIds())[0]!)).toBe(true);
    expect(service.interrupted()).toBe(false);
    expect(await read("cursos/x/a.md")).toBe("a de hoje");
  });

  it("marcador que não sai no fim não passa por \"nada mudou\" nem se conclui sozinho depois", async () => {
    await arrange();
    const real = (await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises")).rm;
    vi.mocked(fs.rm).mockImplementation((path, options) => (String(path) === marker() ? Promise.reject(fail("EIO")) : real(path, options)));
    const service = backups();
    const error = await service.restore("2027-01-01").catch((reason: unknown) => reason);
    vi.mocked(fs.rm).mockImplementation(real);
    expect(error).toMatchObject({ partial: true });
    expect(service.interrupted()).toBe(true);

    await put("cursos/x/a.md", "estudei depois do aviso");
    await backups().finishInterrupted();
    expect(await read("cursos/x/a.md")).toBe("estudei depois do aviso");
  });

  it("marcador que nem abre também vira aviso", async () => {
    await mkdir(marker(), { recursive: true });
    const service = backups();
    await service.finishInterrupted();
    expect(service.interrupted()).toBe(true);
  });

  it("a rotação não apaga as cópias citadas por uma restauração pendente", async () => {
    await arrange();
    await failMidway();
    const cited = await ids();
    for (let day = 0; day < 12; day++) {
      nextDay();
      await backups().ensureDaily();
    }
    expect(await ids()).toEqual(expect.arrayContaining(cited));
  });

  it("arquivo somente leitura: nada muda e o erro diz qual é", async () => {
    await arrange();
    await chmod(join(root, "cursos", "x", "c.md"), 0o444);
    const service = backups();
    await expect(service.restore("2027-01-01")).rejects.toMatchObject({ file: "cursos/x/c.md", partial: false });
    expect(await lessons()).toEqual(["a de hoje", "b de hoje", "c de hoje", "d de hoje"]);
    expect(service.interrupted()).toBe(false);
    expect(await preIds()).toEqual([]);
    await chmod(join(root, "cursos", "x", "c.md"), 0o666);
  });

  it("duas falhas seguidas: continua apontando a cópia de antes da primeira, e ela desfaz a mistura", async () => {
    await arrange();
    await failMidway("b");
    const [first] = await preIds();
    clock = new Date(2027, 0, 1, 10, 0, 30);
    await put("cursos/x/a.md", "estudei depois do aviso");
    const service = await failMidway("c");

    expect(await preIds()).toHaveLength(2);
    expect(JSON.parse(await readFile(marker(), "utf8"))).toMatchObject({ before: first });
    expect(existsSync(stopped())).toBe(true);
    expect(service.pendingBefore()).toBe(first);
    for (let day = 0; day < 12; day++) {
      nextDay();
      await backups().ensureDaily();
    }
    const reopened = backups();
    await reopened.finishInterrupted();
    expect(reopened.pendingBefore()).toBe(first);
    expect(await reopened.restore(first!)).toBe(true);
    expect(await lessons()).toEqual(["a de hoje", "b de hoje", "c de hoje", "d de hoje"]);
    expect(reopened.pendingBefore()).toBeNull();
  });

  it("processo morto e conclusão travada na abertura: aponta a cópia de antes da primeira tentativa", async () => {
    await arrange();
    await killMidway();
    const [first] = await preIds();
    clock = new Date(2027, 0, 1, 12);
    const service = backups();
    await withLocked("d", () => service.finishInterrupted());

    expect(await preIds()).toHaveLength(2);
    expect(JSON.parse(await readFile(marker(), "utf8"))).toMatchObject({ before: first });
    expect(existsSync(stopped())).toBe(true);
    expect(service.pendingBefore()).toBe(first);
  });

  it("com o marcador ilegível, uma nova falha não chama a mistura de cópia boa", async () => {
    await arrange();
    await failMidway("b");
    await writeFile(marker(), "{");
    clock = new Date(2027, 0, 1, 12);
    await put("cursos/x/a.md", "estudei depois do aviso");
    expect((await failMidway("c")).pendingBefore()).toBeNull();
  });

  it.each([
    // Sem espaço nem para um arquivo vazio, o aviso se perde na próxima abertura.
    ["o disco encheu", "ENOSPC", () => true, false],
    ["o marcador travou", "EPERM", (path: string) => path.startsWith(marker()), true],
  ])("quando %s antes de anotar a falha, a próxima abertura não conclui por cima do estudo", async (_what, code, refused, warned) => {
    await arrange();
    let failing = false;
    await withRefusedOpen(code, (path) => failing && refused(path), () => failMidway("b", () => { failing = true; }));
    await put("cursos/x/a.md", "estudei depois do aviso");

    const reopened = backups();
    await reopened.finishInterrupted();
    expect(await read("cursos/x/a.md")).toBe("estudei depois do aviso");
    expect(reopened.interrupted()).toBe(warned);
  });

  it("sem conseguir anotar a tentativa na abertura, não tenta nem naquela nem na próxima", async () => {
    await arrange();
    await killMidway();
    const service = backups();
    await withRefusedOpen("ENOSPC", (path) => path.startsWith(dir), () => service.finishInterrupted());
    expect(service.interrupted()).toBe(true);
    await put("cursos/x/a.md", "estudei depois do aviso");

    await backups().finishInterrupted();
    expect(await read("cursos/x/a.md")).toBe("estudei depois do aviso");
  });

  it.each([
    ["por instantes, tenta de novo e não sobra nada", 1, false],
    ["de vez, avisa e não conclui sozinho depois", Infinity, true],
  ])("nada mudou e o marcador travou %s", async (_what, refusals, pending) => {
    await arrange();
    const { rm: realRm } = await real();
    let left = refusals;
    vi.mocked(fs.rm).mockImplementation((path, options) => (String(path) === marker() && left-- > 0 ? Promise.reject(fail("EPERM")) : realRm(path, options)));
    const service = backups();
    await withRefusedOpen("ENOSPC", (path) => path.startsWith(root) && path.includes(".tmp-"), () =>
      expect(service.restore("2027-01-01")).rejects.toMatchObject({ partial: false, reason: "disk_full" }));
    vi.mocked(fs.rm).mockImplementation(realRm);
    expect(service.interrupted()).toBe(pending);
    expect(existsSync(marker())).toBe(pending);

    await put("cursos/x/a.md", "estudei depois do aviso");
    await backups().finishInterrupted();
    expect(await read("cursos/x/a.md")).toBe("estudei depois do aviso");
  });

  /** Outro programa segura o marcador: nada o grava, troca ou apaga e, sem `readable`, nem lê. */
  const withHeldMarker = async (readable: boolean, run: () => Promise<unknown>, held = () => true) => {
    const actual = await real();
    const refuse = (path: unknown) => String(path) === marker() && held();
    vi.mocked(fs.readFile).mockImplementation(((...args: Parameters<typeof actual.readFile>) =>
      (!readable && refuse(args[0]) ? Promise.reject(fail("EBUSY")) : actual.readFile(...args))) as typeof actual.readFile);
    vi.mocked(fs.open).mockImplementation((...args) => (refuse(args[0]) ? Promise.reject(fail("EBUSY")) : actual.open(...args)));
    vi.mocked(fs.rm).mockImplementation((...args) => (refuse(args[0]) ? Promise.reject(fail("EBUSY")) : actual.rm(...args)));
    vi.mocked(fs.rename).mockImplementation((from, to) => (refuse(to) ? Promise.reject(fail("EPERM")) : actual.rename(from, to)));
    try {
      await run();
    } finally {
      vi.mocked(fs.readFile).mockImplementation(actual.readFile);
      vi.mocked(fs.open).mockImplementation(actual.open);
      vi.mocked(fs.rm).mockImplementation(actual.rm);
      vi.mocked(fs.rename).mockImplementation(actual.rename);
    }
  };

  it.each([
    ["nem para ler", false],
    ["só para gravar e apagar", true],
  ])("marcador travado na abertura, %s: avisa, e a abertura seguinte não conclui por cima do estudo", async (_what, readable) => {
    await arrange();
    await killMidway();
    const before = await lessons();
    const [first] = await preIds();
    const service = backups();
    await withHeldMarker(readable, () => service.finishInterrupted());
    expect(service.interrupted()).toBe(true);
    expect(await lessons()).toEqual(before);
    await put("cursos/x/a.md", "estudei depois do aviso");

    const reopened = backups();
    await reopened.finishInterrupted();
    expect(await read("cursos/x/a.md")).toBe("estudei depois do aviso");
    expect(reopened.interrupted()).toBe(true);
    expect(reopened.pendingBefore()).toBe(first);
  });

  it("só pode ser concluída sozinha a partir da primeira troca", async () => {
    await arrange();
    const actual = await real();
    const seen: string[] = [];
    const note = (step: string) => seen.push(`${step}: ${existsSync(marker()) && !existsSync(stopped()) ? "conclui" : "só avisa"}`);
    vi.mocked(fs.open).mockImplementation((...args) => {
      if (String(args[0]).startsWith(root) && String(args[0]).includes(".tmp-")) note("temporário");
      return actual.open(...args);
    });
    vi.mocked(fs.rename).mockImplementation((from, to) => {
      if (String(to).startsWith(root)) note("troca");
      return actual.rename(from, to);
    });
    await backups().restore("2027-01-01");
    vi.mocked(fs.open).mockImplementation(actual.open);
    vi.mocked(fs.rename).mockImplementation(actual.rename);
    expect(seen).toEqual([...Array(4).fill("temporário: só avisa"), ...Array(4).fill("troca: conclui")]);
  });

  it("marcador travado só por instantes na abertura: lê de novo e conclui", async () => {
    await arrange();
    await killMidway();
    let left = 2;
    const service = backups();
    await withHeldMarker(false, () => service.finishInterrupted(), () => left-- > 0);
    expect(await lessons()).toEqual(RESTORED);
    expect(service.interrupted()).toBe(false);
    expect((await readdir(dir)).filter((name) => name.startsWith("restauracao"))).toEqual([]);
  });

  it("marcador travado logo que nasce e nada mudou: a próxima abertura não faz a restauração", async () => {
    await arrange();
    const today = await lessons();
    await withHeldMarker(false, async () => {
      const held = vi.mocked(fs.open).getMockImplementation()!;
      vi.mocked(fs.open).mockImplementation((...args) => (String(args[0]).startsWith(root) && String(args[0]).includes(".tmp-") ? Promise.reject(fail("ENOSPC")) : held(...args)));
      await expect(backups().restore("2027-01-01")).rejects.toThrow();
    }, () => existsSync(marker()));
    expect(existsSync(marker())).toBe(true);
    expect(await lessons()).toEqual(today);

    await put("cursos/x/a.md", "estudei depois do aviso");
    await backups().finishInterrupted();
    expect(await lessons()).toEqual(["estudei depois do aviso", ...today.slice(1)]);
  });
});
