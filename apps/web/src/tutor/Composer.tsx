import type { SelectorEngineId } from "@tino/core";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { routeHref } from "../app/routes.ts";
import { flags } from "../flags.ts";
import { useMessages } from "../language/language.ts";
import { useProviderLogin } from "../settings/providerLogin.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Composer.module.css";
import { keepDraft, readDraft } from "./draftStore.ts";
import { tutorMessages } from "./messages.ts";
import { ModelPicker } from "./ModelPicker.tsx";
import { choose, providerName } from "./modelChoice.ts";
import { useSendBlock } from "./useSendBlock.ts";

type ComposerProps = {
  initialDraft: string;
  /** Guarda o rascunho com esta chave; quem envia apaga o guardado quando o servidor aceita a mensagem. */
  draftKey?: string;
  placeholder?: string;
  /** Pega o foco ao montar. Falso quando a caixa não é o centro da tela. */
  autoFocus?: boolean;
  running: boolean;
  /** Pode devolver o motivo de uma recusa: o texto volta para a caixa. */
  onSend: (message: string) => Promise<string | null> | void;
  onStop: () => void;
};

/** Sem seletor, a conversa usa o Claude e só pausa o envio se o login estiver ausente. */
export function Composer(props: ComposerProps) {
  return flags.enginePicker ? (
    <PickerComposer {...props} />
  ) : (
    <ClaudeComposer {...props} />
  );
}

function ClaudeComposer(props: ComposerProps) {
  const { state } = useProviderLogin("claude", true);
  const notice = state === "desconectado"
    ? { provider: "Claude", kind: "blocked", other: null } as const
    : state === "naoInstalado"
      ? { provider: "Claude", kind: "missing", other: null } as const
      : null;
  return <ComposerView {...props} picker={false} notice={notice} />;
}

function PickerComposer(props: ComposerProps) {
  const notice = useSendBlock(true);
  return <ComposerView {...props} picker notice={notice} />;
}

/** O bloqueio oferece o outro provedor só quando ele não está sabidamente desconectado. */
function blockedText(t: typeof tutorMessages.pt.composer, provider: string, other: SelectorEngineId | null) {
  if (other === "claude") return t.notConnectedBackToClaude(provider);
  return other === "codex" ? t.notConnectedUseCodex(provider) : t.notConnected(provider);
}

function subscribeConnection(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

function ComposerView({
  initialDraft,
  draftKey,
  placeholder,
  autoFocus = true,
  running,
  onSend,
  onStop,
  picker,
  notice,
}: ComposerProps & { picker: boolean; notice: ReturnType<typeof useSendBlock> }) {
  const t = useMessages(tutorMessages).composer;
  const offline = useSyncExternalStore(subscribeConnection, () => navigator.onLine === false, () => false);
  const blocked = notice?.kind === "blocked" ? notice.provider : null;
  // Um rascunho vindo da rota (initialDraft) vale mais que o guardado.
  const [draft, setDraftState] = useState(() => initialDraft || (draftKey ? readDraft(draftKey) : ""));
  function setDraft(text: string) {
    setDraftState(text);
    if (draftKey) keepDraft(draftKey, text);
  }
  const [refusal, setRefusal] = useState<string | null>(null);
  const noticeId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useHotkey(["Escape"], () => running && onStop(), true);
  // Ao voltar com um rascunho guardado, o cursor fica no fim do texto, pronto para continuar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: só ao abrir a caixa.
  useEffect(() => {
    const input = inputRef.current;
    if (draftKey && input?.value) input.setSelectionRange(input.value.length, input.value.length);
  }, []);
  const sendRef = useRef<HTMLButtonElement>(null);
  // Reenviada e aceita, a mensagem que ainda estava na caixa já foi: o guardado sumiu, e ela some também.
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running) {
      // A recusa por outro turno em andamento deixa de valer quando ele termina.
      setRefusal(null);
      if (draftKey && !readDraft(draftKey)) setDraftState("");
    }
    wasRunning.current = running;
  }, [running, draftKey]);
  // Parou ou terminou com o foco no botão Parar: ele vira Enviar, desligado sem texto, e o foco volta para a caixa.
  useLayoutEffect(() => {
    const button = sendRef.current;
    if (!running && button?.disabled && document.activeElement === button) inputRef.current?.focus();
  }, [running]);
  // Ao sair do bloqueio (login feito ou volta ao Claude), o leitor de tela ouve que o envio voltou.
  const [wasBlocked, setWasBlocked] = useState(false);
  if (blocked && !wasBlocked) setWasBlocked(true);

  async function send(message: string) {
    setRefusal(null);
    const refused = await onSend(message);
    if (!refused) return;
    // O que foi digitado enquanto a recusa chegava fica depois da mensagem devolvida.
    const restore = (typed: string) => (typed ? `${message}\n\n${typed}` : message);
    setRefusal(refused);
    setDraftState(restore);
    if (!draftKey) return;
    // Sem nada digitado depois, o guardado ainda é a própria mensagem.
    const kept = readDraft(draftKey);
    keepDraft(draftKey, restore(kept.trim() === message ? "" : kept));
  }

  function submit() {
    if (running) return onStop();
    const message = draft.trim();
    if (!message || blocked || offline) return;
    // Só a caixa esvazia: o guardado fica até o envio ser aceito (chat-turns).
    setDraftState("");
    void send(message);
  }

  return (
    <div className={styles.wrap}>
      {offline ? (
        <div className={styles.blocked}>
          <Icon name="info" className={styles.blockedIcon} />
          <p id={noticeId} role="status">{t.offline}</p>
        </div>
      ) : refusal ? (
        <div className={styles.blocked}>
          <Icon name="info" className={styles.blockedIcon} />
          <p id={noticeId} role="alert">{refusal}</p>
        </div>
      ) : notice ? (
        <div className={notice.kind === "blocked" ? styles.blocked : `${styles.blocked} ${styles.unsure}`}>
          <Icon name="info" className={styles.blockedIcon} />
          <p id={noticeId}>
            {notice.kind === "blocked"
              ? blockedText(t, notice.provider, notice.other)
              : notice.kind === "missing"
                ? t.notInstalled
                : t.loginUnknown(notice.provider)}
          </p>
          <span className={styles.blockedActions}>
            <a href={routeHref({ screen: "settings", provider: notice.provider === "Claude" ? "claude" : "codex" })} className={styles.blockedAction}>
              {notice.kind === "unknown" ? t.checkLogin : t.howToConnect}
            </a>
            {notice.other ? (
              /* Link leva a outra tela; botão faz uma ação aqui (card 235): cada um com a aparência do seu papel. */
              <Button variant="outline" className={styles.blockedButton} onClick={() => {
                  // O botão some junto com o aviso: o foco vai para a caixa, pronta para enviar.
                  choose({ provider: notice.other ?? undefined });
                  inputRef.current?.focus();
                }}>
                {t.use(providerName(notice.other))}
              </Button>
            ) : null}
          </span>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {offline ? null : blocked ? t.paused(blocked) : wasBlocked ? t.resumed : null}
      </p>
      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <textarea
          id="message-input"
          ref={inputRef}
          rows={1}
          aria-label={t.message}
          aria-describedby={offline || refusal || notice ? noticeId : undefined}
          placeholder={placeholder ?? t.placeholder}
          className={styles.input}
          autoFocus={autoFocus}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!running) submit();
          }}
        />
        <div className={styles.tools}>
          {picker ? <ModelPicker /> : null}
          <button
            ref={sendRef}
            type="submit"
            aria-label={running ? t.stop : t.send}
            className={running ? `${styles.send} ${styles.stop}` : styles.send}
            aria-describedby={(offline || blocked) && !running ? noticeId : undefined}
            disabled={!running && (!draft.trim() || !!blocked || offline)}
          >
            <Icon name={running ? "stop" : "send"} />
          </button>
        </div>
      </form>
      <p className={styles.hint}>
        <span><Kbd>Enter</Kbd> {t.hintSend}</span>
        <span><Kbd>Shift Enter</Kbd> {t.hintNewLine}</span>
        {running ? <span><Kbd>Esc</Kbd> {t.hintStop}</span> : null}
      </p>
    </div>
  );
}
