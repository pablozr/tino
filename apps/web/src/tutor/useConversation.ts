import { useQuery } from "@tanstack/react-query";
import { conversationResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Sem `courseId`, a conversa geral do dia; com ele, o chat contínuo do estudo. */
export function useConversation(courseId?: string) {
  return useQuery({
    queryKey: courseId ? [...queryKeys.conversation, courseId] : queryKeys.conversation,
    queryFn: () => getJson(courseId ? `/api/courses/${courseId}/conversation` : "/api/conversation", conversationResponseSchema),
  });
}
