import { describe, expect, it } from "vitest";
import { hotkeyApplies } from "./useHotkey.ts";

// Elemento de mentira: entende só os seletores simples que o useHotkey usa (tag, [attr] e [attr='valor']).
function element(tag: string, attrs: Record<string, string> = {}) {
  return {
    matches(selector: string) {
      return selector.split(",").some((part) => {
        const match = /^(\w+)?(?:\[([\w-]+)(?:='([^']*)')?\])?$/.exec(part.trim());
        if (!match) return false;
        const [, wantTag, attr, value] = match;
        if (wantTag && wantTag !== tag) return false;
        if (attr && !(attr in attrs)) return false;
        if (attr && value !== undefined && attrs[attr] !== value) return false;
        return true;
      });
    },
  } as unknown as EventTarget;
}

const body = element("body");

function press(key: string, target: EventTarget, mods: Partial<Record<"ctrlKey" | "altKey" | "metaKey", boolean>> = {}) {
  return { key, target, ctrlKey: false, altKey: false, metaKey: false, ...mods };
}

describe("hotkeyApplies", () => {
  describe("Hoje: Enter abre a sessão selecionada", () => {
    it("com foco no corpo da tela, o atalho age", () => {
      expect(hotkeyApplies(press("Enter", body), ["Enter"], false)).toBe(true);
    });
    it("com foco no botão Começar, o Enter fica com o botão", () => {
      expect(hotkeyApplies(press("Enter", element("button")), ["Enter"], false)).toBe(false);
    });
    it("com foco no link Por que essa ordem?, o Enter fica com o link", () => {
      expect(hotkeyApplies(press("Enter", element("a", { href: "#/tutor" })), ["Enter"], false)).toBe(false);
    });
    it("j e setas continuam com foco num botão", () => {
      expect(hotkeyApplies(press("j", element("button")), ["ArrowDown", "j"], false)).toBe(true);
    });
  });

  describe("Hoje: Espaço mostra a resposta da lembrança", () => {
    it("com foco no corpo da tela, o atalho age", () => {
      expect(hotkeyApplies(press(" ", body), [" "], false)).toBe(true);
    });
    it("com foco num botão, o Espaço fica com o botão", () => {
      expect(hotkeyApplies(press(" ", element("button")), [" "], false)).toBe(false);
    });
  });

  describe("Revisão: Enter vai ao próximo cartão e, no resumo, volta ao Hoje", () => {
    it("com foco no corpo da tela, o atalho age", () => {
      expect(hotkeyApplies(press("Enter", body), ["Enter"], false)).toBe(true);
    });
    it("com foco numa linha do resumo que abre a correção, o Enter fica com ela", () => {
      expect(hotkeyApplies(press("Enter", element("button", { "aria-expanded": "false" })), ["Enter"], false)).toBe(false);
    });
    it("com foco numa opção (role radio), o Enter fica com ela", () => {
      expect(hotkeyApplies(press("Enter", element("button", { role: "radio" })), ["Enter"], false)).toBe(false);
      expect(hotkeyApplies(press("Enter", element("div", { role: "radio" })), ["Enter"], false)).toBe(false);
    });
    it("os números das opções continuam com foco num botão", () => {
      expect(hotkeyApplies(press("2", element("button", { role: "radio" })), ["1", "2", "3"], false)).toBe(true);
    });
  });

  describe("campos e modificadores", () => {
    it("campo de texto ignora o atalho, salvo quando pedido", () => {
      expect(hotkeyApplies(press("g", element("input")), ["g"], false)).toBe(false);
      expect(hotkeyApplies(press("Escape", element("textarea")), ["Escape"], true)).toBe(true);
    });
    it("Esc num botão continua sendo da tela", () => {
      expect(hotkeyApplies(press("Escape", element("button")), ["Escape"], true)).toBe(true);
    });
    it("Ctrl, Alt ou Meta desligam o atalho", () => {
      expect(hotkeyApplies(press("Enter", body, { ctrlKey: true }), ["Enter"], false)).toBe(false);
      expect(hotkeyApplies(press("Enter", body, { altKey: true }), ["Enter"], false)).toBe(false);
    });
    it("tecla fora da lista não age", () => {
      expect(hotkeyApplies(press("x", body), ["Enter"], false)).toBe(false);
    });
    it("alvo sem matches (window) é tratado como corpo da tela", () => {
      expect(hotkeyApplies(press("Enter", {} as EventTarget), ["Enter"], false)).toBe(true);
    });
  });
});
