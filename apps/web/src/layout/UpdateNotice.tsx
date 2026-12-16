import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./UpdateNotice.module.css";

/**
 * Estado da atualização automática que o desktop expõe pelo preload (cards 287 e 288). No navegador a ponte não existe.
 * `canRestart` vem só do desktop: falso durante uma sessão de estudo, e o `restart` revalida antes de agir.
 */
const desktopUpdateStatusSchema = z.discriminatedUnion("state", [
  z.object({ state: z.enum(["idle", "downloading", "error", "offline"]) }),
  z.object({ state: z.literal("ready"), canRestart: z.boolean() }),
  z.object({
    state: z.literal("portable"),
    version: z.string().trim().min(1),
    releaseUrl: z.url({ protocol: /^https$/, normalize: true }),
  }),
]);

type DesktopUpdateStatus = z.infer<typeof desktopUpdateStatusSchema>;

interface UpdateBridge {
  getStatus(): Promise<DesktopUpdateStatus>;
  restart(): Promise<boolean>;
}

declare global {
  interface Window {
    tinoUpdate?: UpdateBridge;
  }
}

const SILENT: DesktopUpdateStatus = { state: "idle" };
export const UPDATE_POLL_MS = 60_000;

/** O que chega da ponte é conferido: formato estranho, rejeição ou link que não é https vira silêncio. */
async function readStatus(bridge: UpdateBridge): Promise<DesktopUpdateStatus> {
  try {
    const result = desktopUpdateStatusSchema.safeParse(await bridge.getStatus());
    return result.success ? result.data : SILENT;
  } catch {
    return SILENT;
  }
}

/** Consulta ao abrir, a cada minuto e quando a janela volta ao foco. */
function useUpdateStatus(bridge: UpdateBridge | undefined): DesktopUpdateStatus {
  const [status, setStatus] = useState<DesktopUpdateStatus>(SILENT);
  useEffect(() => {
    if (!bridge) return;
    let alive = true;
    const refresh = () => {
      void readStatus(bridge).then((next) => {
        if (alive) setStatus(next);
      });
    };
    refresh();
    const timer = setInterval(refresh, UPDATE_POLL_MS);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [bridge]);
  return status;
}

/**
 * Aviso discreto da atualização. A região `role="status"` existe desde o início, vazia nos estados silenciosos
 * (nenhum, baixando, erro), para o leitor de tela anunciar quando o texto aparece.
 */
export function UpdateNotice({ bridge = window.tinoUpdate }: { bridge?: UpdateBridge }) {
  const text = useMessages(layoutMessages).update;
  const status = useUpdateStatus(bridge);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const hintId = useId();
  if (!bridge) return null;

  const restart = () => {
    if (status.state !== "ready" || !status.canRestart || busy) return;
    setBusy(true);
    bridge
      .restart()
      .catch(() => false)
      .then((ok) => {
        setFailed(!ok);
        setBusy(false);
      });
  };

  return (
    <div role="status" className={styles.region}>
      {status.state === "ready" ? (
        <div className={styles.notice}>
          <p className={styles.text}>{text.ready}</p>
          <Button
            variant="outline"
            className={styles.action}
            aria-disabled={!status.canRestart || busy}
            aria-describedby={!status.canRestart ? hintId : undefined}
            onClick={restart}
          >
            {text.restart}
          </Button>
          <a className={styles.link} href="https://github.com/pablozr/tino/releases/latest" target="_blank" rel="noreferrer">
            {text.notes}
          </a>
          {!status.canRestart ? (
            <p id={hintId} className={styles.hint}>
              {text.finishSession}
            </p>
          ) : null}
          {failed && status.canRestart ? (
            <p className={styles.hint}>{text.restartFailed}</p>
          ) : null}
        </div>
      ) : null}
      {status.state === "portable" ? (
        <div className={styles.notice}>
          <p className={styles.text}>
            {text.available(status.version)}{" "}
            <a className={styles.link} href={status.releaseUrl} target="_blank" rel="noreferrer">
              {text.download}
            </a>
          </p>
        </div>
      ) : null}
    </div>
  );
}
