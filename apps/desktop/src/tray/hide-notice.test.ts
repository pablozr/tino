import { describe, expect, it } from "vitest";
import { createHideNotice, HIDE_NOTICE_TEXT, HIDE_NOTICE_TITLE } from "./hide-notice";

function setup(alreadyShown = false, markFails = false, language: "pt" | "en" = "pt") {
  let stored = alreadyShown;
  const shown: { title: string; content: string }[] = [];
  const notice = createHideNotice({
    shown: () => stored,
    markShown: () => {
      if (markFails) throw new Error("disco cheio");
      stored = true;
    },
    show: (item) => shown.push(item),
    language: () => language,
  });
  return { notice, shown, stored: () => stored };
}

describe("createHideNotice", () => {
  it("avisa na primeira vez que a janela é escondida e guarda que avisou", () => {
    const { notice, shown, stored } = setup();
    notice.onHidden();
    expect(shown).toEqual([{ title: HIDE_NOTICE_TITLE, content: HIDE_NOTICE_TEXT }]);
    expect(HIDE_NOTICE_TITLE).toBe("O Tino continua aberto");
    expect(HIDE_NOTICE_TEXT).toBe("O Tino continua aberto aqui. Para sair, use Sair neste ícone.");
    expect(HIDE_NOTICE_TEXT).toContain("Para sair, use Sair");
    expect(stored()).toBe(true);
  });

  it("em inglês cita o Quit da bandeja", () => {
    const { notice, shown } = setup(false, false, "en");
    notice.onHidden();
    expect(shown).toEqual([{
      title: "Tino is still running",
      content: "Tino is still open here. To quit, choose Quit on this icon.",
    }]);
    expect(shown[0]!.content).toContain("choose Quit");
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
