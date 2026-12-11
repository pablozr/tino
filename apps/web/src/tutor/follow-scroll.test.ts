import { describe, expect, it } from "vitest";
import { createFollower } from "./follow-scroll.ts";

/** Área de 500 px de altura que limita a rolagem como o navegador; `grow` imita texto chegando, `scrollTo` imita quem rola. */
function box(height = 1000) {
  let top = 0;
  const state = {
    scrollHeight: height,
    clientHeight: 500,
    get scrollTop() {
      return top;
    },
    set scrollTop(value: number) {
      top = Math.max(0, Math.min(value, state.scrollHeight - state.clientHeight));
    },
  };
  const follower = createFollower(state);
  return {
    state,
    follower,
    grow(px: number) {
      state.scrollHeight += px;
      follower.onResize();
    },
    scrollTo(value: number) {
      state.scrollTop = value;
      follower.onScroll();
    },
  };
}

describe("createFollower", () => {
  it("leva ao fim quando abre e acompanha o texto que chega", () => {
    const b = box();
    b.follower.onResize();
    expect(b.state.scrollTop).toBe(500);
    b.grow(120);
    b.grow(465);
    expect(b.state.scrollTop).toBe(1085);
  });

  it("para de acompanhar quando quem lê sobe", () => {
    const b = box();
    b.follower.onResize();
    b.scrollTo(300);
    b.grow(200);
    expect(b.state.scrollTop).toBe(300);
    expect(b.follower.following()).toBe(false);
  });

  it("volta a acompanhar ao descer até o fim", () => {
    const b = box();
    b.follower.onResize();
    b.scrollTo(100);
    expect(b.follower.following()).toBe(false);
    b.scrollTo(480);
    b.grow(200);
    expect(b.state.scrollTop).toBe(700);
  });

  it("descer sem chegar ao fim não retoma", () => {
    const b = box(2000);
    b.follower.onResize();
    b.scrollTo(200);
    b.scrollTo(900);
    b.grow(100);
    expect(b.state.scrollTop).toBe(900);
  });

  it("a própria rolagem, com texto que chegou no meio, não para de acompanhar", () => {
    const b = box();
    b.follower.onResize();
    b.state.scrollHeight += 300;
    b.follower.onScroll();
    expect(b.follower.following()).toBe(true);
  });

  it("pergunta nova volta ao fim mesmo lendo mais acima", () => {
    const b = box();
    b.follower.onResize();
    b.scrollTo(100);
    b.follower.follow();
    b.grow(50);
    expect(b.state.scrollTop).toBe(550);
  });
});
