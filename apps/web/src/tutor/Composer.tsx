import type { SelectorEngineId } from "@tino/core";
import { useEffect, useId, useRef, useState } from "react";
import { routeHref } from "../app/routes.ts";
import { flags } from "../flags.ts";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Kbd } from "../ui/Kbd.tsx";
import { useHotkey } from "../ui/useHotkey.ts";
import styles from "./Composer.module.css";
import { keepDraft, readDraft } from "./draftStore.ts";
import { ModelPicker } from "./ModelPicker.tsx";
import { choose, providerName } from "./modelChoice.ts";
import { useSendBlock } from "./useSendBlock.ts";

type ComposerProps = {
  initialDraft: string;
  /** Com a flag, guarda o rascunho com esta chave enquanto o app está aberto (card 234). */
  draftKey?: string;
  placeholder?: string;
  running: boolean;
  onSend: (message: string) => void;
  onStop: () => void;
};

/** Com a flag `enginePicker`, a caixa ganha o seletor (card 218) e o aviso de provedor desconectado (card 216). */
export function Composer(props: ComposerProps) {
  return flags.enginePicker ? (
    <PickerComposer {...props} />
  ) : (
    <ComposerView {...props} draftKey={undefined} picker={false} notice={null} />
  );
}

function PickerComposer(props: ComposerProps) {
  const notice = useSendBlock(true);
  return <ComposerView {...props} picker notice={notice} />;
}

/** Fim da frase do bloqueio: o atalho para o outro provedor, quando ele não está sabidamente desconectado. */
function alternative(other: SelectorEngineId | null) {
  if (other === "claude") return ", ou volte para o Claude";
  return other === "codex" ? ", ou use o Codex" : "";
}

function ComposerView({
  initialDraft,
  draftKey,
  placeholder = "Diga o que quer estudar ou cole um link",
  running,
  onSend,
  onStop,
  picker,
  notice,
}: ComposerProps & { picker: boolean; notice: ReturnType<typeof useSendBlock> }) {
  const blocked = notice?.kind === "blocked" ? notice.provider : null;
  // Um rascunho vindo da rota (initialDraft) vale mais que o guardado.
  const [draft, setDraftState] = useState(() => initialDraft || (draftKey ? readDraft(draftKey) : ""));
  function setDraft(text: string) {
    setDraftState(text);
    if (draftKey) keepDraft(draftKey, text);
  }
  const noticeId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useHotkey(["Escape"], () => running && onStop(), true);
  // Ao voltar com um rascunho guardado, o cursor fica no fim do texto, pronto para continuar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: só ao abrir a caixa.
  useEffect(() => {
    const input = inputRef.current;
    if (draftKey && input?.value) input.setSelectionRange(input.value.length, input.value.length);
  }, []);
  // Ao sair do bloqueio (login feito ou volta ao Claude), o leitor de tela ouve que o envio voltou.
  const [wasBlocked, setWasBlocked] = useState(false);
  if (blocked && !wasBlocked) setWasBlocked(true);

  function submit() {
    if (running) return onStop();
    const message = draft.trim();
    if (!message || blocked) return;
    setDraft("");
    onSend(message);
  }

  return (
    <div className={styles.wrap}>
      {notice ? (
        <div className={notice.kind === "blocked" ? styles.blocked : `${styles.blocked} ${styles.unsure}`}>
          <Icon name="info" className={styles.blockedIcon} />
          <p id={noticeId}>
            {notice.kind === "blocked"
              ? `O ${notice.provider} ainda não está conectado. Conecte para enviar${alternative(notice.other)}.`
              : `Não deu para confirmar o login do ${notice.provider}. Você pode enviar; se a resposta falhar, confira o login.`}
          </p>
          <span className={styles.blockedActions}>
            <a href={routeHref({ screen: "settings", provider: notice.provider === "Claude" ? "claude" : "codex" })} className={styles.blockedAction}>
              {notice.kind === "blocked" ? "Ver como conectar" : "Conferir o login"}
            </a>
            {notice.other ? (
              /* Link leva a outra tela; botão faz uma ação aqui (card 235): cada um com a aparência do seu papel. */
              <Button variant="outline" className={styles.blockedButton} onClick={() => {
                  // O botão some junto com o aviso: o foco vai para a caixa, pronta para enviar.
                  choose({ provider: notice.other ?? undefined });
                  inputRef.current?.focus();
                }}>
                {`Usar o ${providerName(notice.other)}`}
              </Button>
            ) : null}
          </span>
        </div>
      ) : null}
      <p role="status" className="sr-only">
        {blocked ? `Envio pausado: o ${blocked} não está conectado.` : wasBlocked ? "Envio liberado." : null}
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
          aria-label="Mensagem"
          aria-describedby={notice ? noticeId : undefined}
          placeholder={placeholder}
          className={styles.input}
          autoFocus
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
            type="submit"
            aria-label={running ? "Parar" : "Enviar"}
            className={running ? `${styles.send} ${styles.stop}` : styles.send}
            aria-describedby={blocked && !running ? noticeId : undefined}
            disabled={!running && (!draft.trim() || !!blocked)}
          >
            <Icon name={running ? "stop" : "send"} />
          </button>
        </div>
      </form>
      <p className={styles.hint}>
        <span><Kbd>Enter</Kbd> enviar</span>
        <span><Kbd>Shift Enter</Kbd> nova linha</span>
        <span><Kbd>Esc</Kbd> parar</span>
      </p>
    </div>
  );
}
