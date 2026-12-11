/**
 * Fechar a janela só esconde: o Tino segue na bandeja com o servidor rodando.
 * Na primeira vez avisamos por um balão da bandeja; um arquivo em `userData` guarda que já avisou.
 */

export const HIDE_NOTICE_TITLE = "O Tino continua aberto";
export const HIDE_NOTICE_TEXT = "O Tino continua aberto aqui. Para sair, use Sair neste ícone.";

export function createHideNotice(deps: {
  shown: () => boolean;
  markShown: () => void;
  show: (notice: { title: string; content: string }) => void;
}): { onHidden: () => void } {
  let done = false;
  return {
    onHidden() {
      if (done || deps.shown()) {
        done = true;
        return;
      }
      done = true;
      deps.show({ title: HIDE_NOTICE_TITLE, content: HIDE_NOTICE_TEXT });
      try {
        deps.markShown();
      } catch {
        // Sem gravar, o aviso volta na próxima abertura do app; melhor do que não avisar.
      }
    },
  };
}
