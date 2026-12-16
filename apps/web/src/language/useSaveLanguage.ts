import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Language } from "@tino/core";
import { languagePreferenceSchema } from "@tino/core/api/language.schema.ts";
import { postForJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

const sameInAnyLanguage = new Set<unknown>([...queryKeys.language, ...queryKeys.engines, ...queryKeys.enginePreference]);

/** Grava o idioma no servidor; as telas trocam quando ele confirma. */
export function useSaveLanguage() {
  const queryClient = useQueryClient();
  return useMutation({
    // Trocas seguidas são gravadas em ordem, então a última escolha vale.
    scope: { id: "language" },
    mutationFn: (language: Language) => postForJson("/api/language", { language }, languagePreferenceSchema),
    onSuccess: async (body) => {
      // Uma leitura ainda em andamento poderia devolver o idioma anterior.
      await queryClient.cancelQueries({ queryKey: queryKeys.language });
      queryClient.setQueryData(queryKeys.language, body);
      // O servidor também escreve frases no idioma escolhido. O login dos provedores não muda, e relê-lo faria os cartões piscarem.
      void queryClient.invalidateQueries({ predicate: (query) => !sameInAnyLanguage.has(query.queryKey[0]) });
    },
  });
}
