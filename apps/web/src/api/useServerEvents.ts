import { useQueryClient } from "@tanstack/react-query";
import { serverEventSchema } from "@tino/core/api/response.schema.ts";
import { vaultTopicSchema } from "@tino/core/ports/vault.schema.ts";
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
    let source: EventSource | null = null;
    let connectedBefore = false;
    let paused = false;
    // O navegador permite 6 conexões por servidor, somando todas as abas, e cada EventSource ocupa uma. Só a aba à vista
    // mantém a dela: sem isso, com 6 abas abertas a sétima fica em branco e as outras param de carregar e de enviar.
    const open = () => {
      if (source || document.visibilityState === "hidden") return;
      source = new EventSource(`${apiBase()}/api/events`);
      source.onopen = () => setConnected(true);
      source.onerror = () => setConnected(false);
      source.onmessage = (message) => {
        const parsed = serverEventSchema.safeParse(JSON.parse(message.data));
        if (!parsed.success) return;
        const event = parsed.data;
        if (event.type === "hello") {
          // Todo hello depois do primeiro é uma reconexão: eventos podem ter se perdido no intervalo.
          // Se foi só a aba que ficou escondida, o servidor é o mesmo e basta reler o que vem dos estudos.
          if (connectedBefore && !paused) void queryClient.invalidateQueries();
          else if (connectedBefore) for (const queryKey of keysForTopics(vaultTopicSchema.options)) void queryClient.invalidateQueries({ queryKey });
          connectedBefore = true;
          paused = false;
          return;
        }
        for (const queryKey of keysForTopics(event.topics)) void queryClient.invalidateQueries({ queryKey });
      };
    };
    const close = () => {
      source?.close();
      source = null;
    };
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return open();
      if (source) paused = true;
      close();
    };
    // A página guardada para o voltar do navegador também seguraria a conexão.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) open();
    };
    open();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", close);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", close);
      window.removeEventListener("pageshow", onShow);
      close();
    };
  }, [queryClient]);

  useEffect(() => {
    if (connected) {
      setStalled(false);
      return;
    }
    // Escondida, a aba nem tenta conectar: a espera só conta enquanto ela está à vista.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "hidden") timer = setTimeout(() => setStalled(true), STALL_MS);
    };
    wait();
    document.addEventListener("visibilitychange", wait);
    return () => {
      document.removeEventListener("visibilitychange", wait);
      clearTimeout(timer);
    };
  }, [connected]);

  return { connected, stalled };
}
