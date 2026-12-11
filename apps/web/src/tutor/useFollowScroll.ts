import { useEffect, useRef, useState } from "react";
import { createFollower } from "./follow-scroll.ts";

/**
 * Liga `createFollower` à área rolável (`scrollRef`) e ao conteúdo dentro dela (`contentRef`), que um `ResizeObserver`
 * vigia. `turnStartedAt` muda a cada pergunta nova e volta a seguir o fim.
 */
export function useFollowScroll(turnStartedAt: number | undefined) {
  const [scroll, scrollRef] = useState<HTMLElement | null>(null);
  const [content, contentRef] = useState<HTMLElement | null>(null);
  const follower = useRef<ReturnType<typeof createFollower> | null>(null);

  useEffect(() => {
    if (!scroll || !content) return;
    const current = createFollower(scroll);
    follower.current = current;
    const onScroll = () => current.onScroll();
    scroll.addEventListener("scroll", onScroll, { passive: true });
    const resize = new ResizeObserver(() => current.onResize());
    resize.observe(content);
    return () => {
      scroll.removeEventListener("scroll", onScroll);
      resize.disconnect();
      follower.current = null;
    };
  }, [scroll, content]);

  useEffect(() => {
    if (turnStartedAt !== undefined) follower.current?.follow();
  }, [turnStartedAt]);

  return { scrollRef, contentRef };
}
