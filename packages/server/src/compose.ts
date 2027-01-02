import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { DEFAULT_LIMITS, createClaudeGrader, createClaudeRuntime, createClaudeTutor, createCodexRuntime } from "@tino/agent";
import { createSqliteIndex } from "@tino/index";
import { createBackups, createFileVault } from "@tino/vault";
import { toLocalDate } from "@tino/core";
import type { DirectionTask, RunningTurn, ServerConfig } from "@tino/core";
import { cliModelReaders } from "./config/cli-models.ts";
import { createCliUpdates } from "./config/cli-updates.ts";
import { createEngineCatalog } from "./config/engine-catalog.ts";
import { codexPilotProfile, ensureCodexPilotHome } from "./config/codex-pilot.ts";
import { enginePreferenceStore } from "./config/engine-preference.ts";
import { createLanguagePreference } from "./config/language-preference.ts";
import { vaultHash } from "./config/load-config.ts";
import { findOnPath } from "./config/provider-login-status.ts";
import { createApp } from "./http/create-app.ts";
import { createSseHub } from "./http/sse.ts";
import { createFakeGrader } from "./dev/fake-grader.ts";
import { createFakeTutor } from "./dev/fake-tutor.ts";
import { createRunLogSink } from "./logging/run-log.ts";
import { createMcpHttp } from "./mcp/read-only-http.ts";
import { codexCli } from "./mcp/run-codex-cli.ts";
import { backupRoutes } from "./routes/backup.routes.ts";
import { boardRoutes } from "./routes/board.routes.ts";
import { chatRoutes } from "./routes/chat.routes.ts";
import { conversationRoutes } from "./routes/conversation.routes.ts";
import { directionRoutes } from "./routes/direction.routes.ts";
import { engineRoutes } from "./routes/engine.routes.ts";
import { eventsRoutes } from "./routes/events.routes.ts";
import { healthRoutes } from "./routes/health.routes.ts";
import { languageRoutes } from "./routes/language.routes.ts";
import { lessonRoutes } from "./routes/lesson.routes.ts";
import { calibrationRoutes } from "./routes/calibration.routes.ts";
import { evidenceRoutes } from "./routes/evidence.routes.ts";
import { mistakesRoutes } from "./routes/mistakes.routes.ts";
import { overviewRoutes } from "./routes/overview.routes.ts";
import { progressRoutes } from "./routes/progress.routes.ts";
import { reviewRoutes } from "./routes/review.routes.ts";
import { routineRoutes } from "./routes/routine.routes.ts";
import { savedRoutes } from "./routes/saved.routes.ts";
import { studyRoutes } from "./routes/study.routes.ts";
import { todayRoutes } from "./routes/today.routes.ts";
import { trailRoutes } from "./routes/trail.routes.ts";
import { createRunningWork } from "./queue/running-work.ts";
import { createSerialQueue } from "./queue/serial-queue.ts";
import { fetchPageTitle } from "./saved/fetch-page-title.ts";
import { startDayWatch } from "./scheduler/day-watch.ts";
import { createEnsureToday } from "./usecases/ensure-today.ts";
import { focusFirstCourse } from "./usecases/focus-course.ts";
import { createGradePending } from "./usecases/grade-pending.ts";
import { createPreparations } from "./usecases/preparations.ts";

/** Liga vault, índice, orientador e rotas; `start` escuta só em 127.0.0.1 e `stop` desliga tudo na ordem inversa. */
export function compose(config: ServerConfig, log: (message: string) => void) {
  const now = () => new Date();
  const startedAt = now().toISOString();
  const vault = focusFirstCourse(createFileVault({ root: config.dataDir, log }), log);
  const index = createSqliteIndex({ file: config.indexFile, vaultRoot: config.dataDir, source: vault, log });
  const runLog = createRunLogSink(config.logDir, log);
  // Escritas de revisão, avaliações, sessão do dia e perfil (ferramenta do agente) fazem ler-modificar-gravar; em série para uma não pisar na outra.
  const serialize = createSerialQueue();
  // O que custa minutos e dinheiro segue sem o cliente; `stop` interrompe e espera gravar o que houver.
  const turns = createRunningWork<RunningTurn>();
  const directionRuns = createRunningWork<DirectionTask>();
  const mapBuilds = createRunningWork<true>();
  const mcp = config.mcpHttp
    ? createMcpHttp({ port: config.port, serialize, now: Date.now, allowWrites: config.mcpHttpWrites })
    : undefined;
  const engineStorage = { file: config.enginePreferenceFile, vaultDir: config.dataDir };
  const preferences = enginePreferenceStore(engineStorage);
  const language = createLanguagePreference({ file: config.languageFile, vaultDir: config.dataDir, enabled: config.languageChoice ?? false });
  const pilotProfile = codexPilotProfile(config.enginePreferenceFile);
  const resolvePilotHome = () => ensureCodexPilotHome(pilotProfile, config.dataDir);
  // O orientador fictício não abre as CLIs reais.
  const catalog = createEngineCatalog(config.models, config.tutor === "claude"
    ? { ...cliModelReaders({ cwd: config.dataDir, resolveCodexHome: resolvePilotHome }), log }
    : undefined);
  const chatPreference = config.enginePicker && config.tutor === "claude"
    ? { store: preferences, catalog }
    : undefined;
  const selectChatRuntime: NonNullable<Parameters<typeof createClaudeTutor>[0]["selectChatRuntime"]> = async () => {
    const preference = await preferences.read();
    if (preference?.engineId !== "codex") return null;
    if (!mcp || !(await catalog.catalogPreference(preference))) {
      throw new Error("Piloto Codex indisponível.");
    }
    const executable = await findOnPath("codex", process.env.PATH, true);
    if (!executable) throw new Error("Codex CLI nativo não encontrado.");
    return {
      model: preference.modelId,
      open: (ctx) => createCodexRuntime({
        model: preference.modelId,
        effort: preference.effort,
        runCli: codexCli(executable, resolvePilotHome, config.dataDir),
        withRound: (signal, run) => mcp.withRound({ ...ctx, signal }, run, { maxCalls: ctx.limits.chat.maxToolRounds }),
      }),
    };
  };
  const fetchTitle = (url: string) => fetchPageTitle(url);
  const runtime = createClaudeRuntime();
  const tutor =
    config.tutor === "fake"
      ? createFakeTutor({ vault, serialize, delayMs: 120 })
      : createClaudeTutor({
        vault, index, cwd: config.dataDir, models: config.models, runtime, serialize, fetchTitle,
        ...(mcp ? { selectChatRuntime } : {}),
        authorSources: true,
        language: () => language.current(),
        onRun: (record) => void runLog.write(record),
      });
  const grader =
    config.tutor === "fake"
      ? createFakeGrader()
      : createClaudeGrader({ cwd: config.dataDir, models: config.models, runtime, language: () => language.current(), onRun: (record) => void runLog.write(record) });
  const preparations = createPreparations({ vault, tutor, language });
  const ensureToday = createEnsureToday({ vault, now, serialize });
  const gradePending = createGradePending({ vault, grader, now, serialize });
  const logError = (err: unknown) => log(err instanceof Error ? (err.stack ?? err.message) : String(err));
  // Junto das preferências do computador, fora dos estudos; o índice é descartável e não serve de lugar.
  const backups = createBackups({ root: config.dataDir, dir: join(dirname(config.languageFile), "backups", vaultHash(config.dataDir)), now, log });
  // Na fila das gravações, para a cópia sair coerente. A abertura não espera por ela, mas toda gravação pedida enquanto ela roda espera,
  // e a primeira do dia pode levar segundos em pastas grandes (ADR 0028).
  const backupToday = () => void serialize(() => backups.ensureDaily());
  const sse = createSseHub();

  const app = createApp({
    port: config.port,
    devOrigins: config.devOrigins,
    webDist: config.webDist,
    mcpRouter: mcp?.router,
    log,
    language,
    routers: config.mcpDesktop ? [] : [
      backupRoutes({ backups, serialize, ensureToday, log: logError, language }),
      healthRoutes({ tutor, index, models: config.models, startedAt, vaultHash: vaultHash(config.dataDir) }),
      engineRoutes(catalog, engineStorage, undefined, resolvePilotHome, language, config.tutor === "claude" ? createCliUpdates(log) : undefined),
      languageRoutes(language),
      overviewRoutes({ vault, tutor, now, restoreInterrupted: backups.interrupted }),
      todayRoutes({ vault, index, ensureToday, now, serialize, language, answering: () => turns.get("") !== null }),
      lessonRoutes({ vault, tutor, grader, now, preparations, serialize, language }),
      progressRoutes({ vault, now, serialize, language }),
      studyRoutes({ vault, serialize, language }),
      routineRoutes({ vault, now, serialize, language }),
      trailRoutes({ vault, tutor, builds: mapBuilds, serialize, now, language }),
      mistakesRoutes({ vault, index, now, language }),
      calibrationRoutes({ vault, now, language }),
      evidenceRoutes({ vault, now, language }),
      reviewRoutes({ vault, now, serialize, gradePending, log: logError, language }),
      directionRoutes({ vault, tutor, now, runs: directionRuns, preparations, serialize, log: logError, language }),
      boardRoutes({ vault, now, language }),
      savedRoutes({ vault, now, serialize, fetchTitle, log, language }),
      conversationRoutes({ vault, turns, now, language }),
      chatRoutes({ vault, tutor, turns, now, log, chatPreference, language }),
      eventsRoutes({ sse }),
    ],
  });
  const opened = Promise.withResolvers<void>();
  // Até a abertura terminar, só a sonda do app instalado tem resposta; os outros pedidos esperam, para não ler estudos pela metade.
  const server = createServer((req, res) => {
    if (req.url === "/health") app(req, res);
    else void opened.promise.then(() => app(req, res));
  });

  let unwatch = () => {};
  let dayWatch = { stop: () => {} };

  return {
    withMcpRound: mcp?.withRound,
    async start() {
      // Antes de tudo: o vigia do cofre cria a pasta, e é a falta dela que indica instalação nova.
      if (!config.mcpDesktop) await language.chooseInitial().catch(logError);
      // Escuta antes de mexer nos estudos e nas cópias: uma segunda instância para aqui, com a porta ocupada.
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(config.port, "127.0.0.1", () => {
          server.off("error", reject);
          resolve();
        });
      });
      log(`escutando em 127.0.0.1:${config.port} (hoje ${toLocalDate(now())})`);
      // Uma restauração cortada no meio termina antes de qualquer leitura ou gravação dos estudos.
      if (!config.mcpDesktop) await serialize(() => backups.finishInterrupted());
      if (config.rebuildIndex) await index.rebuild();
      else index.sync().catch(logError);
      // A cópia entra na fila antes da sessão do dia, então pega os estudos como estavam.
      if (!config.mcpDesktop) {
        backupToday();
        ensureToday.ensure().catch(logError);
      }

      unwatch = vault.watch((topics) => {
        // A conversa não é indexada: um turno do chat não deve forçar um sync.
        if (topics.some((topic) => topic !== "conversation")) index.markDirty();
        sse.broadcast({ type: "change", topics });
        // O dia que abriu vazio é montado assim que o chat escreve o perfil ou a primeira aula.
        if (!config.mcpDesktop && (topics.includes("profile") || topics.includes("courses"))) ensureToday.ensure().catch(logError);
      });
      const newDay = () => {
        backupToday();
        return ensureToday.ensure();
      };
      if (!config.mcpDesktop) dayWatch = startDayWatch({ now, ensure: newDay, log });
      opened.resolve();

      if (config.mcpDesktop && mcp) {
        try {
          await mcp.offerDesktopRound({
            vault, index, serialize, now, models: config.models,
            limits: DEFAULT_LIMITS, cwd: config.dataDir, env: {},
            runtime: { open() { throw new Error("Acesso do Desktop restrito a leitura."); } },
            fetchTitle: async () => null,
            signal: new AbortController().signal, counters: new Map(),
            proposed: { draft: null }, parentRunId: null,
            emit: () => {}, onCall: () => {}, onRun: () => {},
          });
          log("Credencial de leitura do Desktop disponível por até 10 minutos.");
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Erro desconhecido.";
          log(`Credencial de leitura do Desktop indisponível. ${reason}`);
        }
      }
    },
    async stop() {
      mcp?.close();
      dayWatch.stop();
      unwatch();
      await Promise.all([turns.stopAll(), preparations.stopAll(), directionRuns.stopAll(), mapBuilds.stopAll(), tutor.close()]);
      // Espera a fila (cópia, restauração, gravações), mas main.ts encerra o processo em SHUTDOWN_LIMIT_MS, pronta ou não.
      // Cortada ali, a cópia não vale e a restauração segue as regras da próxima abertura (ADR 0028).
      await serialize(async () => {});
      sse.closeAll();
      server.closeAllConnections();
      await new Promise<void>((resolve) => (server.listening ? server.close(() => resolve()) : resolve()));
      index.close();
    },
  };
}
