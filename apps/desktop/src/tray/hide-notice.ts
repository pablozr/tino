import { trayMessages } from "./messages";

type Language = keyof typeof trayMessages;

/**
 * Fechar a janela só esconde: o Tino segue na bandeja com o servidor rodando.
 * Na primeira vez avisamos por um balão da bandeja; um arquivo em `userData` guarda que já avisou.
 */

export const HIDE_NOTICE_TITLE = trayMessages.pt.hideTitle;
export const HIDE_NOTICE_TEXT = trayMessages.pt.hideText;

export function createHideNotice(deps: {
  shown: () => boolean;
  markShown: () => void;
  show: (notice: { title: string; content: string }) => void;
  language?: () => Language;
}): { onHidden: () => void } {
  let done = false;
  return {
    onHidden() {
      if (done || deps.shown()) {
        done = true;
        return;
      }
      done = true;
      const text = trayMessages[deps.language?.() ?? "pt"];
      deps.show({ title: text.hideTitle, content: text.hideText });
      try {
        deps.markShown();
      } catch {
        // Sem gravar, o aviso volta na próxima abertura do app; melhor do que não avisar.
      }
    },
  };
}
