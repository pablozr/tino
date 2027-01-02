import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { addDays, askedIn, overviewResponseSchema, toLocalDate } from "@tino/core";
import { createFileVault } from "@tino/vault";
import { afterEach, expect, it } from "vitest";
import { directionFileSample } from "../../../core/src/direction/direction.test-data.ts";
import { sampleCards, sampleLesson, sampleSteps } from "../../../core/src/lesson/lesson.test-data.ts";
import { openFakeApp } from "../testing/fake-app.ts";
import { createTempVaults } from "../testing/temp-vault.ts";

const vaults = createTempVaults();
const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const clean of cleanups.splice(0).reverse()) await clean();
  await vaults.cleanup();
});

const now = new Date();
const AT = now.toISOString();
const TODAY = toLocalDate(now);
const YESTERDAY = addDays(TODAY, -1);
const step = sampleSteps()[0]!;
const good = { courseId: "exemplo", lessonId: "02-segunda" };
const bad = { courseId: "exemplo", lessonId: "01-primeira" };
const key = (ref: typeof good) => `${ref.courseId}/${ref.lessonId}`;
const fsrs = { due: AT, stability: 1, difficulty: 1, elapsedDays: 0, scheduledDays: 1, learningSteps: 0, reps: 1, lapses: 0, state: 2, lastReview: AT };

/** Um arquivo de cada tipo do cofre, com um registro estragado e, onde há vários, um bom. */
const FILES: Record<string, unknown> = {
  "progresso.json": { version: 1, lessons: { [key(good)]: { completedAt: AT }, [key(bad)]: { completedAt: 5 } } },
  "passos.json": { version: 1, lessons: { [key(good)]: { "aviso-perdido": { asked: "antes", prediction: 1, at: { prediction: AT } } }, [key(bad)]: { x: { asked: 5 } } } },
  "estudos.json": { version: 1, archived: ["antigo", 5] },
  "rotina.json": { version: 1, days: [{ weekday: 9 }] },
  "revisao.json": { version: 1, cards: { [`${key(good)}#chave`]: { kind: "texto", log: [], fsrs }, [`${key(bad)}#x`]: { kind: "texto", log: 5 } } },
  [`avaliacoes/${YESTERDAY}.json`]: { version: 1, assessments: [{ id: 5 }] },
  "hoje.json": { version: 1, date: TODAY, items: [{ id: 5 }] },
  [`sessoes/${YESTERDAY}.json`]: { version: 1, date: YESTERDAY, items: [{ id: 5 }] },
  "rumos/2026-12-31-teste.json": { ...directionFileSample(), version: 1, researchedAt: 5 },
  "entrada/teste.json": { id: "teste", kind: 5 },
  [`conversas/${TODAY}.jsonl`]: { at: 5 },
  "conversas/cursos/exemplo.jsonl": { at: 5 },
  "perfil.md": "---\nupdatedAt: [\n---\nPerfil",
  "plano.md": "---\nupdatedAt: [\n---\nPlano",
  "cursos/exemplo/03-terceira.md": "---\ntitle: [\n---\nAula",
};
/** Não são lidos ao abrir: o aviso sai na tela que os usa. */
const LATER = /^(sessoes|conversas)\//;

const LOCKED = ["today/ensure", "courses/exemplo/lessons/02-segunda/steps", "courses/exemplo/lessons/02-segunda/exercise", "progress/lessons", "courses/exemplo/archive"];

const SCREENS: Record<string, string[]> = {
  Agora: ["overview", "today", "routine"],
  Estudo: ["courses/exemplo/trail", "courses/exemplo/evidence", "courses/exemplo/mistakes", "courses/exemplo/calibration"],
  aula: ["courses/exemplo/lessons/02-segunda", "preparation"],
  Rumo: ["directions", "board"],
  Conversa: ["conversation", "courses/exemplo/conversation"],
  cópias: ["backups"],
};

async function open(damaged: Record<string, string>) {
  const { root } = await vaults.make();
  await createFileVault({ root }).writeLesson("exemplo", sampleLesson({ id: "02-segunda", title: "Segunda", prerequisites: undefined, cards: sampleCards(), steps: sampleSteps() }));
  for (const [file, text] of Object.entries(damaged)) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), text);
  }
  const { call, stop } = await openFakeApp(vaults, root);
  cleanups.push(stop);
  return { root, call, get: (path: string) => call("GET", path) };
}

const contents = async (root: string) => {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Promise.all(files.map((entry) => readFile(join(entry.parentPath, entry.name), "utf8")));
};

const whole = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));
const DAMAGE: Record<string, (value: unknown) => string> = {
  vazio: () => "",
  cortado: (value) => whole(value).slice(0, -8),
  "de versão futura": (value) => (typeof value === "string" ? value : JSON.stringify({ ...(value as object), version: 99 })),
  "com um registro inválido": whole,
};

it.each(Object.keys(DAMAGE))("cada arquivo %s: nenhuma tela para, o aluno é avisado ao abrir e o conteúdo fica guardado", { timeout: 60_000 }, async (kind) => {
  const damaged = Object.fromEntries(Object.entries(FILES).map(([file, value]) => [file, DAMAGE[kind]!(value)]));
  const at = await open(damaged);
  const problems: string[] = [];
  // O que uma versão mais nova gravou é só leitura: gravar nele falha, dizendo por quê.
  const newer = kind === "de versão futura";

  const { issues } = overviewResponseSchema.parse((await at.get("overview")).json);
  for (const [file, text] of Object.entries(damaged)) {
    if (text === "" && file.endsWith(".jsonl")) continue;
    if (!LATER.test(file) && !issues.some(({ path }) => path.startsWith(file.replace(/\.[a-z]+$/, "")))) problems.push(`${file}: sem aviso ao abrir`);
  }

  const visit = (when: string) => Promise.all(Object.entries(SCREENS).flatMap(([screen, routes]) => routes.map(async (route) => {
    const { status, text } = await at.get(route);
    if (status !== 200) problems.push(`${when}, ${screen}: /${route} ${status} ${text}`);
  })));
  await visit("ao abrir");
  // O aluno segue estudando com os arquivos ruins no lugar.
  const lesson = "courses/exemplo/lessons/02-segunda";
  for (const [route, body, status] of [
    ["today/ensure", {}, 204],
    [`${lesson}/steps`, { stepId: step.id, asked: askedIn(step), move: { kind: "predict", option: 1 } }, 200],
    [`${lesson}/exercise`, { option: 2, text: "", confidence: "acho", elapsedMs: 1 }, 200],
    ["progress/lessons", good, 204],
    ["courses/exemplo/archive", { archived: false }, 204],
    ["chat", { message: "oi" }, 200],
  ] as const) {
    const res = await at.call("POST", route, body);
    if (newer && LOCKED.includes(route)) {
      if (res.status !== 503 || !res.text.includes("versão mais nova do Tino")) problems.push(`POST /${route} sem o motivo: ${res.status} ${res.text}`);
    } else if (res.status !== status || res.text.includes('"type":"error"')) problems.push(`POST /${route} ${res.status} ${res.text}`);
  }
  await visit("depois de estudar");

  if (newer) {
    expect((await readdir(at.root, { recursive: true })).filter((name) => /\.invalid-.*\.json$/.test(name))).toEqual([]);
    for (const file of Object.keys(damaged).filter((name) => (FILES[name] as { version?: number }).version === 1)) {
      if ((await readFile(join(at.root, file), "utf8")) !== damaged[file]) problems.push(`${file}: saiu do lugar ou mudou`);
      if (!LATER.test(file) && !issues.some((issue) => issue.path === file && issue.newer)) problems.push(`${file}: aviso sem dizer que é de versão mais nova`);
    }
  }
  const kept = await contents(at.root);
  for (const [file, text] of Object.entries(damaged)) {
    // A conversa só cresce no fim; o resto fica inteiro, no lugar ou numa cópia.
    if (!(file.endsWith(".jsonl") ? kept.some((other) => other.startsWith(text)) : kept.includes(text))) problems.push(`${file}: conteúdo perdido`);
  }
  expect(problems).toEqual([]);
});
