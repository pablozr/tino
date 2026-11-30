import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { sampleCase } from "../testing/eval.test-data.ts";
import { createFakeQueryFn } from "../testing/fake-query.test-data.ts";
import { createTinyFixtures } from "../testing/fixture.test-data.ts";
import { runTrial } from "../run/run-trial.ts";
import { recordQueryFn } from "./record-transcript.ts";
import { createReplayQueryFn } from "./replay-query.ts";
import { sanitizeMessage } from "./sanitize-transcript.ts";
import { parseTranscript, serializeTranscript } from "./transcript.ts";

const proposal = {
  rationale: "Revisar a introdução e avançar.",
  items: [
    { kind: "recall", lessonRef: { courseId: "sistemas-distribuidos", lessonId: "01-intro" }, question: "O que é um sistema distribuído?", answer: "Máquinas coordenadas por mensagens." },
    { kind: "lesson", lessonRef: { courseId: "sistemas-distribuidos", lessonId: "02-consistencia" } },
  ],
};
const kase = sampleCase({ id: "session-tiny", suite: "session", mode: "session", turns: undefined, vault: "tiny", expect: { code: [], judge: [] } });
const header = { kind: "header" as const, caseId: "session-tiny", recordedAt: "2026-12-10T09:00:00-03:00", sdkVersion: "0.3.332", claudeCodeVersion: "unknown", models: DEFAULT_MODELS, promptVersions: {} };

let fixtures: Awaited<ReturnType<typeof createTinyFixtures>>;
beforeAll(async () => void (fixtures = await createTinyFixtures()));
afterAll(() => fixtures.dispose());

describe("sanitizeMessage", () => {
  const paths = { vault: "C:\\Users\\x\\AppData\\Local\\Temp\\tino\\vault", home: "C:\\Users\\x" };

  it("mantém só a lista branca e troca os caminhos", () => {
    const clean = sanitizeMessage(
      {
        type: "system",
        subtype: "init",
        apiKeySource: "none",
        model: "claude-test",
        session_id: "abc",
        uuid: "u",
        cwd: paths.vault,
        credential_expires_at: 123,
        plugins: [{ path: "C:\\Users\\x\\plugin" }],
        mcp_servers: [],
        tools: ["Bash", "mcp__tino__search_vault", "WebSearch"],
      },
      paths,
    );
    expect(clean).toEqual({ type: "system", subtype: "init", apiKeySource: "none", model: "claude-test", tools: ["mcp__tino__search_vault", "WebSearch"] });
    const content = sanitizeMessage({ type: "assistant", uuid: "u", session_id: "s", message: { content: [{ type: "text", text: `veja ${paths.vault}\\perfil.md e ${paths.home}\\x` }] } }, paths);
    expect(JSON.stringify(content)).toContain("veja <VAULT>\\\\perfil.md e <HOME>\\\\x");
    expect(JSON.stringify(content)).not.toMatch(/session_id|uuid|Users/);
  });

  it("descarta tipos fora da lista", () => {
    expect(sanitizeMessage({ type: "rate_limit_event" }, paths)).toBeNull();
    expect(sanitizeMessage({ type: "stream_event", event: { type: "message_start" } }, paths)).toBeNull();
  });
});

describe("gravação e replay", () => {
  it("grava a execução, relê o arquivo e reproduz o mesmo resultado sem deriva", async () => {
    const sink: Parameters<typeof recordQueryFn>[1] = [];
    const recorded = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn: recordQueryFn(createFakeQueryFn([[{ tool: "propose_session", input: proposal }, { result: "success" }]]), sink), env: {} });
    expect(sink.some((line) => line.kind === "tool" && line.name === "propose_session" && !line.isError)).toBe(true);

    const transcript = parseTranscript(serializeTranscript([header, ...sink]));
    const replay = createReplayQueryFn(transcript);
    const replayed = await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn: replay.queryFn, env: {} });
    expect(replayed.observation.draft).toEqual(recorded.observation.draft);
    expect(replay.drift).toEqual([]);
  });

  it("registra deriva quando a ferramenta atual rejeita o que a gravação aceitou", async () => {
    const sink: Parameters<typeof recordQueryFn>[1] = [];
    await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn: recordQueryFn(createFakeQueryFn([[{ tool: "propose_session", input: proposal }, { result: "success" }]]), sink), env: {} });
    const transcript = parseTranscript(serializeTranscript([header, ...sink]));
    const broken = { ...transcript, sdk: transcript.sdk.map((line) => JSON.parse(JSON.stringify(line).replaceAll("02-consistencia", "99-nao-existe"))) };
    const replay = createReplayQueryFn(broken);
    await runTrial({ kase, trialIndex: 0, fixtureDir: `${fixtures.dir}/tiny`, models: DEFAULT_MODELS, queryFn: replay.queryFn, env: {} });
    expect(replay.drift).toHaveLength(1);
    expect(replay.drift[0]).toContain("propose_session");
  });

  it("rejeita transcrição sem cabeçalho", () => {
    expect(() => parseTranscript('{"kind":"tool","turn":0,"name":"x","isError":false}\n')).toThrow("cabeçalho");
  });
});
