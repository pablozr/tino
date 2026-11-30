import { useQueryClient } from "@tanstack/react-query";
import { serverEventSchema } from "@tino/core/api/response.schema.ts";
import { useEffect, useState } from "react";
import { apiBase } from "./client.ts";
import { topicKeys } from "./query-keys.ts";

export function useServerEvents() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const source = new EventSource(`${apiBase()}/api/events`);
    let startedAt: string | null = null;
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (message) => {
      const parsed = serverEventSchema.safeParse(JSON.parse(message.data));
      if (!parsed.success) return;
      const event = parsed.data;
      if (event.type === "hello") {
        if (startedAt !== null && startedAt !== event.serverStartedAt) void queryClient.invalidateQueries();
        startedAt = event.serverStartedAt;
        return;
      }
      for (const topic of event.topics) {
        for (const queryKey of topicKeys[topic]) void queryClient.invalidateQueries({ queryKey });
      }
    };
    return () => source.close();
  }, [queryClient]);

  return { connected };
}
