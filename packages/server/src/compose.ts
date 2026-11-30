import { createServer } from "node:http";
import { createClaudeGrader, createClaudeTutor } from "@tino/agent";
import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { toLocalDate } from "@tino/core";
import type { ServerConfig } from "@tino/core";
import { createApp } from "./http/create-app.ts";
import { createSseHub } from "./http/sse.ts";
import { createFakeGrader } from "./dev/fake-grader.ts";
import { createFakeTutor } from "./dev/fake-tutor.ts";
import { createRunLogSink } from "./logging/run-log.ts";
import { boardRoutes } from "./routes/board.routes.ts";
import { chatRoutes } from "./routes/chat.routes.ts";
import { conversationRoutes } from "./routes/conversation.routes.ts";
import { eventsRoutes } from "./routes/events.routes.ts";
import { healthRoutes } from "./routes/health.routes.ts";
import { lessonRoutes } from "./routes/lesson.routes.ts";
import { overviewRoutes } from "./routes/overview.routes.ts";
import { progressRoutes } from "./routes/progress.routes.ts";
import { todayRoutes } from "./routes/today.routes.ts";
import { startDayWatch } from "./scheduler/day-watch.ts";
import { createEnsureToday } from "./usecases/ensure-today.ts";

/** Liga vault, índice, orientador e rotas; `start` escuta só em 127.0.0.1 e `stop` desliga tudo na ordem inversa. */
export function compose(config: ServerConfig, log: (message: string) => void): { start(): Promise<void>; stop(): Promise<void> } {
  const now = () => new Date();
  const startedAt = now().toISOString();
  const vault = createFileVault({ root: config.dataDir });
  const index = createSqliteIndex({ file: config.indexFile, vaultRoot: config.dataDir, source: vault, log });
  const runLog = createRunLogSink(config.logDir, log);
  const tutor =
    config.tutor === "fake"
      ? createFakeTutor({ vault })
      : createClaudeTutor({ vault, index, cwd: config.dataDir, models: config.models, onRun: (record) => void runLog.write(record) });
  const grader =
    config.tutor === "fake"
      ? createFakeGrader()
      : createClaudeGrader({ cwd: config.dataDir, models: config.models, onRun: (record) => void runLog.write(record) });
  const ensureToday = createEnsureToday({ vault, tutor, now, log });
  const sse = createSseHub();

  const app = createApp({
    port: config.port,
    devOrigins: config.devOrigins,
    webDist: config.webDist,
    log,
    routers: [
      healthRoutes({ tutor, index, models: config.models, startedAt }),
      overviewRoutes({ vault, tutor, now }),
      todayRoutes({ vault, index, ensureToday, now }),
      lessonRoutes({ vault, grader, now }),
      progressRoutes({ vault, now }),
      boardRoutes({ vault, now }),
      conversationRoutes({ vault, now }),
      chatRoutes({ vault, tutor, now, log }),
      eventsRoutes({ sse }),
    ],
  });
  const server = createServer(app);

  const logError = (err: unknown) => log(err instanceof Error ? (err.stack ?? err.message) : String(err));
  let unwatch = () => {};
  let dayWatch = { stop: () => {} };

  return {
    async start() {
      if (config.rebuildIndex) await index.rebuild();
      else index.sync().catch(logError);
      ensureToday.ensure().catch(logError);

      unwatch = vault.watch((topics) => {
        // A conversa não é indexada: um turno do chat não deve forçar um sync.
        if (topics.some((topic) => topic !== "conversation")) index.markDirty();
        sse.broadcast({ type: "change", topics });
        if (topics.includes("profile")) ensureToday.ensure().catch(logError);
      });
      dayWatch = startDayWatch({ now, ensure: ensureToday.ensure, log });

      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(config.port, "127.0.0.1", () => {
          server.off("error", reject);
          resolve();
        });
      });
      log(`escutando em 127.0.0.1:${config.port} (hoje ${toLocalDate(now())})`);
    },
    async stop() {
      dayWatch.stop();
      unwatch();
      await tutor.close();
      sse.closeAll();
      server.closeAllConnections();
      await new Promise<void>((resolve) => (server.listening ? server.close(() => resolve()) : resolve()));
      index.close();
    },
  };
}
