/** Distância do fim, em px, que ainda conta como "no fim": absorve arredondamento e um pedaço que acabou de chegar. */
const nearEnd = 48;

type ScrollBox = { scrollTop: number; scrollHeight: number; clientHeight: number };

/**
 * Segue o fim de uma área rolável enquanto o texto cresce. Para de seguir quando quem lê sobe
 * e volta a seguir quando desce até o fim. Só subir conta: a nossa própria rolagem sempre desce,
 * e encolher o conteúdo com a vista no fim não tira do fim.
 */
export function createFollower(box: ScrollBox) {
  let following = true;
  let lastTop = box.scrollTop;
  /** Rola até o fim e guarda onde parou: subir a partir daqui é de quem lê, mesmo se o evento de rolagem não vier. */
  const toEnd = () => {
    box.scrollTop = box.scrollHeight;
    lastTop = box.scrollTop;
  };
  return {
    following: () => following,
    onScroll() {
      const top = box.scrollTop;
      if (box.scrollHeight - top - box.clientHeight <= nearEnd) following = true;
      else if (top < lastTop) following = false;
      lastTop = top;
    },
    /** O conteúdo mudou de tamanho: texto novo, cartão ou diagrama que terminou de desenhar. */
    onResize() {
      if (following) toEnd();
    },
    /** Pergunta nova: volta a seguir mesmo se estava lendo mais acima. */
    follow() {
      following = true;
      toEnd();
    },
  };
}
