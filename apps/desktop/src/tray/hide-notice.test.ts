import { describe, expect, it } from "vitest";
import { createHideNotice, HIDE_NOTICE_TEXT } from "./hide-notice";

function setup(alreadyShown = false, markFails = false) {
  let stored = alreadyShown;
  const shown: { title: string; content: string }[] = [];
  const notice = createHideNotice({
    shown: () => stored,
    markShown: () => {
      if (markFails) throw new Error("disco cheio");
      stored = true;
    },
    show: (item) => shown.push(item),
  });
  return { notice, shown, stored: () => stored };
}

describe("createHideNotice", () => {
  it("avisa na primeira vez que a janela é escondida e guarda que avisou", () => {
    const { notice, shown, stored } = setup();
    notice.onHidden();
    expect(shown).toEqual([{ title: "O Tino continua aberto", content: HIDE_NOTICE_TEXT }]);
    expect(HIDE_NOTICE_TEXT).toContain("Para sair, use Sair");
    expect(stored()).toBe(true);
  });

  it("não repete o aviso ao esconder de novo", () => {
    const { notice, shown } = setup();
    notice.onHidden();
    notice.onHidden();
    expect(shown).toHaveLength(1);
  });

  it("não avisa quando uma abertura anterior já avisou", () => {
    const { notice, shown } = setup(true);
    notice.onHidden();
    expect(shown).toHaveLength(0);
  });

  it("avisa uma vez só mesmo se não conseguir gravar", () => {
    const { notice, shown } = setup(false, true);
    notice.onHidden();
    notice.onHidden();
    expect(shown).toHaveLength(1);
  });
});
