import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import { settingsMessages } from "./messages.ts";
import styles from "./SettingsScreen.module.css";

const infoSchema = z.object({ version: z.string().trim().min(1), portable: z.boolean() });
const resultSchema = z.union([
  z.object({ state: z.enum(["idle", "downloading", "ready", "error", "offline"]) }),
  z.object({
    state: z.literal("portable"),
    version: z.string().trim().min(1),
    releaseUrl: z.literal("https://github.com/pablozr/tino/releases/latest"),
  }),
]);

type Bridge = {
  getInfo(): Promise<unknown>;
  checkForUpdates(): Promise<unknown>;
  getStatus?(): Promise<unknown>;
};
type FolderBridge = { openStudies(): Promise<boolean>; openLogs(): Promise<boolean> };
type Result = z.infer<typeof resultSchema> | { state: "checking" };

function FolderButtons({ folders }: { folders: FolderBridge }) {
  const text = useMessages(settingsMessages).about;
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);

  async function open(folder: keyof FolderBridge) {
    if (opening) return;
    setOpening(true);
    setFailed(false);
    try {
      z.literal(true).parse(await folders[folder]());
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <div className={styles.aboutRow}>
        <Button variant="outline" aria-disabled={opening} onClick={() => open("openStudies")}>{text.openStudies}</Button>
        <Button variant="outline" aria-disabled={opening} onClick={() => open("openLogs")}>{text.openLogs}</Button>
      </div>
      <div role="status" className={styles.updateResult}>{failed && text.folderFailed}</div>
    </>
  );
}

export function AboutSection() {
  const text = useMessages(settingsMessages).about;
  const id = useId();
  const bridge = (globalThis as { tinoUpdate?: Bridge }).tinoUpdate;
  const folders = (globalThis as { tinoFolders?: FolderBridge }).tinoFolders;
  const [info, setInfo] = useState<z.infer<typeof infoSchema> | null>(null);
  const [result, setResult] = useState<Result>();
  const watching = result?.state === "checking" || result?.state === "downloading";
  const busy = result?.state === "checking" || result?.state === "downloading";

  useEffect(() => {
    if (!bridge?.getInfo) return;
    let active = true;
    void bridge.getInfo().then((value) => {
      if (active) setInfo(infoSchema.safeParse(value).data ?? null);
    }).catch(() => {
      if (active) setInfo(null);
    });
    return () => { active = false; };
  }, [bridge]);

  // Enquanto a consulta ou o download corre, a tela acompanha o estado real do serviço.
  useEffect(() => {
    if (!watching || !bridge?.getStatus) return;
    let active = true;
    const refresh = () => {
      void bridge.getStatus!().then((value) => {
        if (!active) return;
        const parsed = resultSchema.safeParse(value);
        if (!parsed.success) return;
        setResult((current) => {
          if (current?.state === "checking") return parsed.data.state === "downloading" ? parsed.data : current;
          if (current?.state === "downloading" && parsed.data.state !== "downloading") return parsed.data;
          return current;
        });
      }).catch(() => {});
    };
    refresh();
    const timer = setInterval(refresh, 250);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [bridge, watching]);

  async function check() {
    if (!bridge || busy) return;
    setResult({ state: "checking" });
    try {
      setResult(resultSchema.parse(await bridge.checkForUpdates()));
    } catch {
      setResult({ state: "error" });
    }
  }

  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>{text.title}</h2>
      <div className={styles.card}>
        <div className={styles.aboutRow}>
          <span className={styles.cardName}>
            Tino {info?.version ?? import.meta.env.TINO_VERSION}
            {info && <span className={styles.badge}>{info.portable ? text.portable : text.installed}</span>}
          </span>
          {info && bridge?.checkForUpdates && (
            <Button variant="outline" aria-disabled={busy} onClick={check}>
              {text.check}
            </Button>
          )}
        </div>
        <div role="status" className={styles.updateResult}>
          {result?.state === "portable" ? (
            <>{text.available(result.version)} <a href={result.releaseUrl} target="_blank" rel="noreferrer">{text.download}</a></>
          ) : result ? text.result[result.state] : null}
        </div>
        {folders && <FolderButtons folders={folders} />}
      </div>
    </section>
  );
}
