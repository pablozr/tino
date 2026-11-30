import { useQuery } from "@tanstack/react-query";
import { conversationResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useConversation() {
  return useQuery({ queryKey: queryKeys.conversation, queryFn: () => getJson("/api/conversation", conversationResponseSchema) });
}
