import { enginePreferenceSchema } from "@tino/core";
import { localPreferenceStore } from "./local-preference.ts";

export function enginePreferenceStore(storage: { file: string; vaultDir: string }) {
  return localPreferenceStore({ ...storage, schema: enginePreferenceSchema });
}
