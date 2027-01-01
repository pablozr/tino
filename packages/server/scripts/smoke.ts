import { spawn } from "node:child_process";
import { cp, mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answerCardResponseSchema, boardResponseSchema, calibrationResponseSchema, chatStreamEventSchema, conversationResponseSchema, evidenceResponseSchema, followUpResponseSchema, lessonResponseSchema, reviewAssessmentsResponseSchema, submitExerciseResponseSchema, todayResponseSchema, trailResponseSchema } from "@tino/core";
import { send } from "../src/testing/test-server.ts";
import { SMOKE_HANG_TIMEOUT_MS, waitForSmokeReadiness, waitForSmokeShutdown } from "./smoke-readiness.ts";

const PORT = 47899;
const json = { "content-type": "application/json" };

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`smoke falhou: ${message}`);
}

await using workspace = await mkdtempDisposable(join(tmpdir(), "tino-smoke-"));
const tmp = workspace.path;
await cp(join(import.meta.dirname, "fixtures", "vault"), join(tmp, "dados"), { recursive: true });
const startedAt = performance.now();
const child = spawn(
  process.execPath,
  [
    join(import.meta.dirname, "..", "src", "main.ts"),
    "--data-dir", join(tmp, "dados"),
    "--port", String(PORT),
    "--tutor", "fake",
    "--parent", "stdin",
    "--index-file", join(tmp, "index.sqlite"),
    "--log-dir", join(tmp, "logs"),
    "--engine-preference-dir", join(tmp, "preference"),
  ],
  { stdio: ["pipe", "ignore", "inherit"] },
);
const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));

try {
  const { connectionMs, indexReadyMs } = await waitForSmokeReadiness(PORT, startedAt, { exited });
  console.log(`smoke: conexão aceita em ${connectionMs} ms; índice ready em ${indexReadyMs} ms desde o início`);

  const ensured = await send(PORT, { method: "POST", path: "/api/today/ensure", headers: json, body: "{}" });
  check(ensured.status === 204, "POST /api/today/ensure não deu 204");
  const today = todayResponseSchema.parse((await send(PORT, { path: "/api/today" })).json);
  const items = today.session?.items ?? [];
  check(today.session?.source === "agent" && today.session.generation.state === "done", "a sessão não foi gerada pelo orientador");
  check(items[0]?.kind === "review" && items[0].lessonRef.lessonId === "01-primeira", "o primeiro item deveria ser a revisão da aula 01");
  check(items[1]?.kind === "lesson" && items[1].lessonRef.lessonId === "02-segunda", "o segundo item deveria ser a aula 02");

  const lesson = await send(PORT, { path: "/api/courses/exemplo/lessons/01-primeira" });
  lessonResponseSchema.parse(lesson.json);
  check(!lesson.text.includes("rubric"), "a aula veio com a régua");
  const submit = await send(PORT, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise", headers: json, body: '{"option":2,"elapsedMs":1000,"confidence":"acho"}' });
  const submitted = submitExerciseResponseSchema.safeParse(submit.json);
  check(submitted.success, "o envio do exercício não devolveu a avaliação e a régua");
  check(submitted.data?.assessment.status === "corrigida", "a avaliação não ficou corrigida pelo corretor de teste");
  const reopened = lessonResponseSchema.parse((await send(PORT, { path: "/api/courses/exemplo/lessons/01-primeira" })).json);
  check(reopened.exerciseResult?.assessment.id === submitted.data?.assessment.id, "o GET da aula não trouxe a avaliação gravada do exercício");
  const followUp = await send(PORT, { method: "POST", path: "/api/courses/exemplo/lessons/01-primeira/exercise/follow-up", headers: json, body: '{"skip":true}' });
  check(followUpResponseSchema.safeParse(followUp.json).success, "o follow-up não devolveu a avaliação e a régua");

  check(calibrationResponseSchema.safeParse((await send(PORT, { path: "/api/courses/exemplo/calibration" })).json).success, "o GET da calibração não passou no esquema");
  const evidence = evidenceResponseSchema.parse((await send(PORT, { path: "/api/courses/exemplo/evidence" })).json);
  check(evidence.lessons[0]?.answers.some((a) => a.source === "exercise") === true, "o GET da prova não trouxe a resposta do exercício");

  const review = items[0];
  const card = review?.kind === "review" ? review.cards[0] : undefined;
  if (review?.kind !== "review" || card === undefined) throw new Error("smoke falhou: a revisão não trouxe cartões");
  const answerBody = JSON.stringify({ ...review.lessonRef, cardId: card.id, ...(card.kind === "selecao" ? { option: 1 } : { text: "minha resposta" }), elapsedMs: 1000, confidence: "acho" });
  const answered = await send(PORT, { method: "POST", path: "/api/reviews/answer", headers: json, body: answerBody });
  const answer = answerCardResponseSchema.safeParse(answered.json);
  check(answer.success, "a resposta do cartão não devolveu a avaliação e a régua");
  check(card.kind === "selecao" ? answer.data?.assessment.status === "corrigida" : answer.data?.assessment.status === "pendente", "o status da avaliação do cartão não bate com o tipo do cartão");
  const resent = answerCardResponseSchema.parse((await send(PORT, { method: "POST", path: "/api/reviews/answer", headers: json, body: answerBody })).json);
  check(resent.assessment.id === answer.data?.assessment.id, "reenviar o cartão não devolveu a mesma avaliação");
  const reviewList = await send(PORT, { path: `/api/reviews/assessments?courseId=${review.lessonRef.courseId}&lessonId=${review.lessonRef.lessonId}` });
  check(reviewAssessmentsResponseSchema.parse(reviewList.json).assessments.some((a) => a.id === answer.data?.assessment.id), "o GET das avaliações da revisão não trouxe a avaliação do cartão");

  const trailBefore = trailResponseSchema.parse((await send(PORT, { path: "/api/courses/exemplo/trail" })).json);
  check(trailBefore.mapped === "none", "a trilha do curso sem conceitos não veio sem mapa");
  check((await send(PORT, { method: "POST", path: "/api/courses/exemplo/trail/build", headers: json, body: "{}" })).status === 204, "POST da trilha não deu 204");
  const trailAfter = trailResponseSchema.parse((await send(PORT, { path: "/api/courses/exemplo/trail" })).json);
  check(trailAfter.mapped === "full" && trailAfter.next !== null, "a trilha montada não veio completa com próximo passo");

  const chat = await send(PORT, { method: "POST", path: "/api/chat", headers: json, body: '{"message":"oi"}' });
  const events = chat.text.split("\n").filter(Boolean).map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
  check(events.some((e) => e.type === "text") && events.at(-1)?.type === "done", "o chat não terminou com texto e done");

  const study = await send(PORT, { method: "POST", path: "/api/chat", headers: json, body: '{"message":"oi","context":{"courseId":"exemplo"}}' });
  const studyEvents = study.text.split("\n").filter(Boolean).map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
  check(studyEvents.at(-1)?.type === "done", "o chat do estudo não terminou com done");
  check(conversationResponseSchema.parse((await send(PORT, { path: "/api/courses/exemplo/conversation" })).json).entries.length === 2, "o GET do chat do estudo não trouxe as 2 entradas");

  check(boardResponseSchema.parse((await send(PORT, { path: "/api/board" })).json).pending > 0, "o quadro não tem pendências");
  const saved = await send(PORT, { method: "POST", path: "/api/saved", headers: json, body: '{"text":"monads em typescript"}' });
  check(saved.status === 201, "POST /api/saved não deu 201");
  check(boardResponseSchema.parse((await send(PORT, { path: "/api/board" })).json).inbox.some((card) => card.title === "monads em typescript"), "o guardado não apareceu na inbox do quadro");
  check((await send(PORT, { path: "/health", headers: { origin: "http://evil.example" } })).status === 403, "Origin estranho não foi recusado");
  check((await send(PORT, { path: "/health", headers: { host: `evil.example:${PORT}` } })).status === 403, "Host estranho não foi recusado");
  check((await send(PORT, { method: "POST", path: "/api/chat", body: '{"message":"oi"}' })).status === 415, "POST sem content-type não deu 415");

  child.stdin.end();
  const code = await waitForSmokeShutdown(exited);
  check(code === 0, `o servidor não encerrou depois de fechar o stdin (saída: ${String(code)}; vigia de travamento: ${SMOKE_HANG_TIMEOUT_MS} ms)`);
  console.log("smoke ok");
} finally {
  child.kill();
  await exited;
}
