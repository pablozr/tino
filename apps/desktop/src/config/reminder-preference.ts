import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

export const reminderSettingSchema = z.strictObject({
  enabled: z.boolean(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

type ReminderSetting = z.infer<typeof reminderSettingSchema>;
export type ReminderPreference = ReminderSetting & { lastNotified: string | null };

const storedSetting = z.object(reminderSettingSchema.shape);
const storedDay = z.object({ lastNotified: z.iso.date() });

/** Lembrete diário, em um arquivo próprio no `userData`: a preferência e o dia local do último aviso. */
export function createReminderPreference(file: string) {
  function read(): ReminderPreference {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      // Sem arquivo ou ilegível: desligado.
    }
    const setting = storedSetting.safeParse(raw).data ?? { enabled: false, time: "19:00" };
    return { ...setting, lastNotified: storedDay.safeParse(raw).data?.lastNotified ?? null };
  }
  const write = (next: ReminderPreference) => writeFileSync(file, JSON.stringify(next));
  return {
    read,
    save: (setting: ReminderSetting) => write({ ...read(), ...setting }),
    markNotified: (day: string) => write({ ...read(), lastNotified: day }),
  };
}
