import { Button } from "../ui/Button.tsx";
import styles from "./EnginesNotice.module.css";

/** Estados da conexão do Codex. Com a flag `enginePicker` vêm de dados simulados; o real vem com o card 203. */
export type CodexState = "desconectado" | "conectando" | "conectado";

/** Texto curto de cada estado, usado na linha do Codex e no aviso ao leitor de tela. */
export const codexStatus: Record<CodexState, string> = {
  desconectado: "Não conectado",
  conectando: "Conferindo o login…",
  conectado: "Conectado, pela sua assinatura do ChatGPT",
};

/** Tempo da conferência simulada (ms): só para os três estados aparecerem na tela. */
export const simulatedCheckMs = 1200;

/** Próximo estado ao pedir a conferência: só sai de "desconectado"; conferindo ou conectado, fica como está. */
export function startCodexCheck(state: CodexState): CodexState {
  return state === "desconectado" ? "conectando" : state;
}

/**
 * Passo a passo de conectar o Codex pela assinatura do ChatGPT (card 215, atrás da flag `enginePicker`).
 * Conectar é só fazer login na conta do serviço; o tino nunca pede senha.
 * Não chama servidor, não roda comando e não guarda credencial: o botão só avança o estado simulado.
 */
export function CodexConnect({ id, state, onCheck }: { id: string; state: CodexState; onCheck: () => void }) {
  const busy = state === "conectando";
  return (
    <section className={styles.connect} aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`} className={styles.connectTitle}>
        Conectar o Codex
      </p>
      {state === "conectado" ? null : (
        <>
          <ol className={styles.steps}>
            <li>Instale o Codex CLI no computador.</li>
            <li>Faça login no Codex com a sua conta do ChatGPT.</li>
            <li>Volte aqui e confira o login.</li>
          </ol>
          <p className={styles.hint}>Conectar é só fazer login na sua conta: o tino não pede nem guarda senha.</p>
          {/* aria-disabled em vez de disabled: o foco fica no botão enquanto confere, sem cair no começo da página. */}
          <Button variant="outline" aria-disabled={busy || undefined} onClick={busy ? undefined : onCheck}>
            {busy ? "Conferindo…" : "Conferir login"}
          </Button>
        </>
      )}
      <p role="status" className={styles.hint}>
        {state === "conectado" ? "Codex conectado. Já dá para escolher o motor acima." : null}
        {state === "conectando" ? "Conferindo o login do Codex…" : null}
      </p>
    </section>
  );
}
