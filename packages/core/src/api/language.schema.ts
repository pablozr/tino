import { z } from "zod";

export const languageSchema = z.enum(["pt", "en"]);

/** Arquivo local `language.json` e corpo de GET e POST /api/language. */
export const languagePreferenceSchema = z.strictObject({ language: languageSchema });
