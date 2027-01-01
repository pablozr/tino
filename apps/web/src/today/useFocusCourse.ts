import { useMutation, useQueryClient } from "@tanstack/react-query";
import { putJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

/** Põe um estudo em foco; a tela só muda quando o servidor devolve o novo passo. */
export function useFocusCourse() {
  const queryClient = useQueryClient();
  const reload = () => queryClient.invalidateQueries({ queryKey: queryKeys.today });
  return useMutation({
    mutationFn: (courseId: string) => putJson("/api/focus", { courseId }),
    onSuccess: reload,
    // Na falha, o motivo aparece já, sem esperar a releitura.
    onError: () => void reload(),
  });
}
