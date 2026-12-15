import { z } from "zod";

export const languageSchema = z.enum(["pt", "en"]);

/** Tipo base sem depender de api.types, para os módulos que não podem fechar ciclo com ele. */
export type LanguageValue = z.infer<typeof languageSchema>;

/** Arquivo local `language.json` e corpo de GET e POST /api/language. */
export const languagePreferenceSchema = z.strictObject({ language: languageSchema });
