import { useQueryClient } from "@tanstack/react-query";
import { serverEventSchema } from "@tino/core/api/response.schema.ts";
import { useEffect, useState } from "react";
import { apiBase } from "./client.ts";
import { keysForTopics } from "./query-keys.ts";

/** Sem conexão por mais que isso, a janela deixa de dizer só "Reconectando" e explica o que pode ser. */
const STALL_MS = 10_000;

export function useServerEvents() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    let source: EventSource;
    let connectedBefore = false;
    const open = () => {
      source = new EventSource(`${apiBase()}/api/events`);
      source.onopen = () => setConnected(true);
      source.onerror = () => setConnected(false);
      source.onmessage = (message) => {
        const parsed = serverEventSchema.safeParse(JSON.parse(message.data));
        if (!parsed.success) return;
        const event = parsed.data;
        if (event.type === "hello") {
          // Todo hello depois do primeiro é uma reconexão: eventos podem ter se perdido no intervalo.
          if (connectedBefore) void queryClient.invalidateQueries();
          connectedBefore = true;
          return;
        }
        for (const queryKey of keysForTopics(event.topics)) void queryClient.invalidateQueries({ queryKey });
      };
    };
    // A página guardada para o voltar do navegador mantém a conexão aberta e gasta uma das 6 que ele permite por servidor:
    // sem fechar aqui, depois de algumas navegações nenhum pedido sai e a tela fica em "Abrindo…".
    const hide = () => {
      source.close();
      setConnected(false);
    };
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) open();
    };
    open();
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      source.close();
    };
  }, [queryClient]);

  useEffect(() => {
    if (connected) {
      setStalled(false);
      return;
    }
    const timer = setTimeout(() => setStalled(true), STALL_MS);
    return () => clearTimeout(timer);
  }, [connected]);

  return { connected, stalled };
}
