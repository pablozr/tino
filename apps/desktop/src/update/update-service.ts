type UpdateState =
  | { state: "idle" | "downloading" | "ready" | "error" }
  | { state: "portable"; version: string; releaseUrl: string };

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1_000;
const RELEASE_URL = "https://github.com/pablozr/tino/releases/latest";

interface UpdateFeed {
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: { version: string } } | null>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void;
}

/** Só libera a instalação em telas sem uma atividade de estudo aberta. URL ausente ou desconhecida bloqueia. */
export function canInstallFrom(page: string): boolean {
  const url = URL.parse(page);
  if (url?.protocol !== "app:" || url.host !== "tino" || url.pathname !== "/index.html") return false;
  const [screen] = url.hash.replace(/^#\/?/, "").split("?");
  return screen === "quadro" || screen === "configuracoes";
}

export function createUpdateService(deps: {
  feed: UpdateFeed;
  installed: boolean;
  onState(state: UpdateState): void;
  onError(error: unknown): void;
}) {
  let status: UpdateState = { state: "idle" };
  let readyVersion: string | undefined;
  let checking: Promise<UpdateState> | undefined;
  let stopped = false;

  function show(next: UpdateState): UpdateState {
    if (status.state === "portable" && next.state === "portable" && status.version === next.version) return status;
    status = next;
    deps.onState(next);
    return status;
  }

  function check(): Promise<UpdateState> {
    if (stopped) return Promise.resolve({ state: "error" });
    if (status.state === "downloading") return Promise.resolve(status);
    checking ??= queryFeed().finally(() => { checking = undefined; });
    return checking;
  }

  async function queryFeed(): Promise<UpdateState> {
    try {
      const update = await deps.feed.checkForUpdates();
      if (stopped) return { state: "error" };
      if (!update) throw new Error("Atualizador indisponível.");
      if (!update.isUpdateAvailable) {
        readyVersion = undefined;
        return show({ state: "idle" });
      }
      if (!deps.installed) return show({ state: "portable", version: update.updateInfo.version, releaseUrl: RELEASE_URL });
      // Após uma falha, só reabilite o instalador já validado se o feed confirmar a mesma versão.
      if (readyVersion === update.updateInfo.version) {
        return status.state === "ready" ? status : show({ state: "ready" });
      }
      readyVersion = undefined;
      show({ state: "downloading" });
      await deps.feed.downloadUpdate();
      if (stopped) return { state: "error" };
      readyVersion = update.updateInfo.version;
      return show({ state: "ready" });
    } catch (error) {
      if (!stopped) {
        show({ state: "error" });
        deps.onError(error);
      }
      return { state: "error" };
    }
  }

  void check();
  const timer = setInterval(() => void check(), CHECK_INTERVAL_MS);
  timer.unref();

  return {
    getStatus: () => status,
    checkForUpdates: check,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
    installOnQuit(page: string, restart = false): boolean {
      if (status.state !== "ready" || !canInstallFrom(page)) return false;
      show({ state: "idle" });
      deps.feed.quitAndInstall(true, restart);
      return true;
    },
  };
}
