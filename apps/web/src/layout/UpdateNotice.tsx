import { useEffect, useState } from "react";
import { z } from "zod";
import { routeHref } from "../app/routes.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { layoutMessages } from "./messages.ts";
import styles from "./UpdateNotice.module.css";

/**
 * Estado da atualização automática que o desktop expõe pelo preload (cards 287 e 288). No navegador a ponte não existe.
 * `canRestart` vem só do desktop: falso durante uma sessão de estudo, e o `restart` revalida antes de agir.
 */
const desktopUpdateStatusSchema = z.discriminatedUnion("state", [
  z.object({ state: z.enum(["idle", "downloading", "error"]) }),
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

const RESTART_TRIES = 10;
const RESTART_WAIT_MS = 300;

/** O desktop só reinicia com Rumo ou as Configurações abertos e sem gravação em curso: abre Rumo e insiste um pouco. */
async function restartFromDirection(bridge: UpdateBridge, canRestart: boolean): Promise<boolean> {
  if (!canRestart) location.hash = routeHref({ screen: "direction" });
  for (let attempt = 0; attempt < RESTART_TRIES; attempt++) {
    if (!canRestart || attempt > 0) await new Promise((resolve) => setTimeout(resolve, RESTART_WAIT_MS));
    if (await bridge.restart().catch(() => false)) return true;
  }
  return false;
}

/**
 * Pop-up da atualização do Tino. A região `role="status"` existe desde o início, vazia nos estados silenciosos
 * (nenhum, baixando, erro), para o leitor de tela anunciar quando o texto aparece. "Depois" vale até o app reabrir.
 */
export function UpdateNotice({ bridge = window.tinoUpdate }: { bridge?: UpdateBridge }) {
  const text = useMessages(layoutMessages).update;
  const status = useUpdateStatus(bridge);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  if (!bridge) return null;

  const update = () => {
    if (status.state !== "ready" || busy) return;
    setBusy(true);
    setFailed(false);
    void restartFromDirection(bridge, status.canRestart).then((ok) => {
      setFailed(!ok);
      setBusy(false);
    });
  };
  const later = <Button aria-disabled={busy} onClick={() => { if (!busy) setDismissed(true); }}>{text.later}</Button>;

  return (
    <div role="status" className={styles.region}>
      {status.state === "ready" && !dismissed ? (
        <div className={styles.notice}>
          <p className={styles.title}>{text.ready}</p>
          <p className={styles.text}>{failed ? text.restartFailed : text.body}</p>
          <div className={styles.actions}>
            <Button variant="primary" aria-disabled={busy} onClick={update}>{busy ? text.updating : text.now}</Button>
            {later}
            <a className={styles.link} href="https://github.com/pablozr/tino/releases/latest" target="_blank" rel="noreferrer">
              {text.notes}
            </a>
          </div>
        </div>
      ) : null}
      {status.state === "portable" && !dismissed ? (
        <div className={styles.notice}>
          <p className={styles.title}>{text.available(status.version)}</p>
          <div className={styles.actions}>
            <a className={styles.link} href={status.releaseUrl} target="_blank" rel="noreferrer">
              {text.download}
            </a>
            {later}
          </div>
        </div>
      ) : null}
    </div>
  );
}
