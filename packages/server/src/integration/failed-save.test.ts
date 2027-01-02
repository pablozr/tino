import { open, readdir, readFile, realpath, rename } from "node:fs/promises";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFileVault } from "@tino/vault";
import { toLocalDate } from "@tino/core";
import { openFakeApp } from "../testing/fake-app.ts";
import { createTempVaults } from "../testing/temp-vault.ts";

const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, open: vi.fn(fs.open), rename: vi.fn(fs.rename) };
});

const vaults = createTempVaults();
let root: string;
let app: Awaited<ReturnType<typeof openFakeApp>>;

beforeEach(async () => {
  // O cofre grava pelo caminho completo; o temporário pode vir com nome curto do Windows (RUNNER~1).
  root = await realpath((await vaults.make()).root);
  app = await openFakeApp(vaults, root);
  await app.call("POST", "today/ensure");
});
afterEach(async () => {
  release();
  await app.stop();
  await vaults.cleanup();
});

const inVault = (path: unknown) => String(path).startsWith(root);
const fail = (code: string, syscall: string, paths: object) => Object.assign(new Error(`${code}: ${syscall} ${root}`), { code, syscall, ...paths });

/** Arquivo preso ou somente leitura: nada entra no lugar dele, e a conversa não abre para acrescentar. */
function hold(code: string) {
  vi.mocked(rename).mockImplementation(async (from, to) => (inVault(to) ? Promise.reject(fail(code, "rename", { path: from, dest: to })) : actual.rename(from, to)));
  vi.mocked(open).mockImplementation(async (path, ...rest) => (inVault(path) && String(path).endsWith(".jsonl") && rest[0] !== 0 ? Promise.reject(fail(code, "open", { path })) : actual.open(path, ...rest)));
}
function fillDisk() {
  vi.mocked(open).mockImplementation(async (path, ...rest) => {
    const handle = await actual.open(path, ...rest);
    if (inVault(path)) {
      vi.spyOn(handle, "writeFile").mockRejectedValue(fail("ENOSPC", "write", {}));
      vi.spyOn(handle, "appendFile").mockRejectedValue(fail("ENOSPC", "write", {}));
    }
    return handle;
  });
}
function release() {
  vi.mocked(rename).mockImplementation(actual.rename);
  vi.mocked(open).mockImplementation(actual.open);
}

const lesson = "courses/exemplo/lessons/01-primeira";
const SAVES: [string, string, object][] = [
  ["exercício", `${lesson}/exercise`, { option: 1, text: "porque sim", confidence: "acho", elapsedMs: 1 }],
  ["cartão", "reviews/answer", { courseId: "exemplo", lessonId: "01-primeira", cardId: "check", text: "minha resposta", confidence: "acho", elapsedMs: 1 }],
  ["conclusão da aula", "progress/lessons", { courseId: "exemplo", lessonId: "01-primeira" }],
  ["conversa", "chat", { message: "minha pergunta" }],
];
const WHY: [string, () => void, RegExp][] = [
  ["arquivo preso (EBUSY)", () => hold("EBUSY"), /não terminou de salvar.*"[a-z0-9-]+\.jsonl?".*(em uso|somente leitura)/],
  ["arquivo somente leitura (EPERM)", () => hold("EPERM"), /não terminou de salvar.*"[a-z0-9-]+\.jsonl?".*(em uso|somente leitura)/],
  ["disco cheio", fillDisk, /não terminou de salvar.*disco.*cheio/],
];

it.each(SAVES.flatMap((save) => WHY.map((why) => [...save, ...why] as const)))("%s (%s %o), %s: o aluno sabe que não salvou e reenviar dá certo", { timeout: 20_000 }, async (_name, route, body, _why, block, message) => {
  block();
  const refused = await app.call("POST", route, body);
  expect(refused.status).toBeGreaterThanOrEqual(500);
  expect(refused.json).toMatchObject({ error: { code: "storage_failed", message: expect.stringMatching(message) as string } });
  // Nem caminho da máquina nem nome do arquivo temporário.
  expect(refused.text).not.toContain("study-");
  expect(refused.text).not.toContain(".tmp-");
  expect((await readdir(root, { recursive: true })).filter((name) => name.includes(".tmp-"))).toEqual([]);

  release();
  const sent = await app.call("POST", route, body);
  expect(sent.status).toBeLessThan(300);
  expect(sent.text).not.toContain('"type":"error"');
  const vault = createFileVault({ root });
  const today = toLocalDate(new Date());
  expect(await vault.readConversation(today)).toHaveLength(route === "chat" ? 2 : 0);
  expect(await vault.listAssessments()).toHaveLength(route === "chat" || route === "progress/lessons" ? 0 : 1);
});

it("um arquivo de leitura preso diz qual é", async () => {
  vi.mocked(open).mockImplementation(async (path, ...rest) => (String(path).endsWith("progresso.json") ? Promise.reject(fail("EBUSY", "open", { path })) : actual.open(path, ...rest)));
  const res = await app.call("GET", "overview");
  expect(res.json).toMatchObject({ error: { code: "storage_failed", message: expect.stringMatching(/não conseguiu abrir "progresso\.json"/) as string } });
});

it("respostas enviadas ao mesmo tempo ficam todas guardadas", { timeout: 20_000 }, async () => {
  const results = await Promise.all([...SAVES, SAVES[0]!].map(([, route, body]) => app.call("POST", route, body)));
  expect(results.map(({ status }) => status < 300)).toEqual(Array(5).fill(true));
  const vault = createFileVault({ root });
  // O exercício enviado duas vezes, por duas abas, conta uma.
  expect((await vault.listAssessments()).map(({ item }) => item.target).sort()).toEqual(["card", "exercise"]);
  expect(Object.keys((await vault.readProgress()).lessons)).toEqual(["exemplo/01-primeira"]);
  expect((await vault.readConversation(toLocalDate(new Date()))).map(({ role }) => role)).toEqual(["user", "assistant"]);
  for (const name of (await readdir(root)).filter((file) => file.endsWith(".json"))) JSON.parse(await readFile(`${root}/${name}`, "utf8"));
});

it.each([
  ["exercício", `${lesson}/exercise`, { option: 1, confidence: "acho", elapsedMs: 1 }, "text", 8000],
  ["continuação", `${lesson}/exercise/follow-up`, {}, "text", 8000],
  ["cartão", "reviews/answer", { courseId: "exemplo", lessonId: "01-primeira", cardId: "check", confidence: "acho", elapsedMs: 1 }, "text", 8000],
  ["conversa", "chat", {}, "message", 8000],
  ["guardar", "saved", {}, "text", 2000],
])("%s com texto longo demais: a mensagem diz o limite", async (_name, route, body, field, limit) => {
  const long = await app.call("POST", route, { ...body, [field]: "é".repeat(limit + 1) });
  expect([long.status, long.json]).toMatchObject([400, { error: { code: "invalid_input", message: `Este texto é longo demais: o limite é de ${limit.toLocaleString("pt-BR")} caracteres. Encurte e envie de novo.` } }]);
  const huge = await app.call("POST", route, { ...body, [field]: "é".repeat(200_000) });
  expect([huge.status, huge.json]).toMatchObject([413, { error: { code: "payload_too_large", message: "Este texto é longo demais. Encurte e envie de novo." } }]);
});
