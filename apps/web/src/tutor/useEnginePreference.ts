import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { EnginePreferenceResponse } from "@tino/core";
import { enginePreferenceResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson, postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

type Preference = NonNullable<EnginePreferenceResponse["preference"]>;

/** Última escolha de provedor, modelo e esforço guardada pelo servidor (card 220). Só com a flag `enginePicker`. */
export function useEnginePreference(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.enginePreference,
    queryFn: () => getJson("/api/engines/preference", enginePreferenceResponseSchema),
    enabled,
  });
}

/** Grava a escolha; o servidor recusa o que não está no catálogo e mantém a anterior. */
export function useSaveEnginePreference() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (preference: Preference) => postForJson("/api/engines/preference", preference, enginePreferenceResponseSchema),
    onSuccess: (body) => queryClient.setQueryData(queryKeys.enginePreference, body),
  });
}
