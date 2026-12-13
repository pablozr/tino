import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { Button } from "../ui/Button.tsx";
import styles from "./SettingsScreen.module.css";

const infoSchema = z.object({ version: z.string().trim().min(1), portable: z.boolean() });
const resultSchema = z.union([
  z.object({ state: z.enum(["idle", "downloading", "ready", "error"]) }),
  z.object({
    state: z.literal("portable"),
    version: z.string().trim().min(1),
    releaseUrl: z.literal("https://github.com/pablozr/tino/releases/latest"),
  }),
]);

type Bridge = { getInfo(): Promise<unknown>; checkForUpdates(): Promise<unknown> };
type FolderBridge = { openStudies(): Promise<boolean>; openLogs(): Promise<boolean> };
type Result = z.infer<typeof resultSchema> | { state: "checking" };

const messages = {
  checking: "Procurando atualização…",
  idle: "O Tino está em dia.",
  downloading: "Baixando atualização…",
  ready: "Atualização pronta. Para instalar, mantenha a tela de Configurações aberta, clique com o botão direito no ícone do Tino perto do relógio e escolha Sair.",
  error: "Não foi possível procurar uma atualização. Tente de novo.",
};

function FolderButtons({ folders }: { folders: FolderBridge }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  async function open(folder: keyof FolderBridge) {
    if (opening) return;
    setOpening(true);
    setError("");
    try {
      z.literal(true).parse(await folders[folder]());
    } catch {
      setError("Não foi possível abrir a pasta. Tente de novo.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <div className={styles.aboutRow}>
        <Button variant="outline" aria-disabled={opening} onClick={() => open("openStudies")}>Abrir pasta dos estudos</Button>
        <Button variant="outline" aria-disabled={opening} onClick={() => open("openLogs")}>Abrir pasta de logs</Button>
      </div>
      <div role="status" className={styles.updateResult}>{error}</div>
    </>
  );
}

export function AboutSection() {
  const id = useId();
  const bridge = (globalThis as { tinoUpdate?: Bridge }).tinoUpdate;
  const folders = (globalThis as { tinoFolders?: FolderBridge }).tinoFolders;
  const [info, setInfo] = useState<z.infer<typeof infoSchema> | null>(null);
  const [result, setResult] = useState<Result>();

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

  async function check() {
    if (!bridge || result?.state === "checking") return;
    setResult({ state: "checking" });
    try {
      setResult(resultSchema.parse(await bridge.checkForUpdates()));
    } catch {
      setResult({ state: "error" });
    }
  }

  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>Sobre</h2>
      <div className={styles.card}>
        <div className={styles.aboutRow}>
          <span className={styles.cardName}>
            Tino {info?.version ?? import.meta.env.TINO_VERSION}
            {info && <span className={styles.badge}>{info.portable ? "Zip portátil" : "Instalador"}</span>}
          </span>
          {info && bridge?.checkForUpdates && (
            <Button variant="outline" aria-disabled={result?.state === "checking"} onClick={check}>
              Procurar atualização
            </Button>
          )}
        </div>
        <div role="status" className={styles.updateResult}>
          {result?.state === "portable" ? (
            <>Versão {result.version} disponível. <a href={result.releaseUrl} target="_blank" rel="noreferrer">Baixar na página da versão</a></>
          ) : result ? messages[result.state] : null}
        </div>
        {folders && <FolderButtons folders={folders} />}
      </div>
    </section>
  );
}
