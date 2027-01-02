import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LessonRef } from "@tino/core";
import { postJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useCompleteLesson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ref: LessonRef) => postJson("/api/progress/lessons", ref),
    // O passo novo chega antes de a tela sair da aula: Agora não abre pedindo a que acabou de ser concluída.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.today }),
  });
}
