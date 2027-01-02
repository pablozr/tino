import { useQuery } from "@tanstack/react-query";
import { conversationResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** De quanto em quanto tempo perguntar por um trabalho que segue no servidor sem esta tela. */
export const runningPollMs = 2000;

/** Sem `courseId`, a conversa geral do dia; com ele, o chat contínuo do estudo. */
export function useConversation(courseId?: string) {
  return useQuery({
    queryKey: courseId ? [...queryKeys.conversation, courseId] : queryKeys.conversation,
    queryFn: () => getJson(courseId ? `/api/courses/${courseId}/conversation` : "/api/conversation", conversationResponseSchema),
    // Resposta sendo gerada fora desta tela (outra aba, ou antes de recarregar): acompanha até ela ser gravada.
    refetchInterval: ({ state }) => (state.data?.running ? runningPollMs : false),
  });
}
