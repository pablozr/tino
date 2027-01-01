import { reminderSettingSchema, type createReminderPreference } from "../config/reminder-preference";
import { isAppSender } from "../window/folders";

/** Canais `reminder:get` e `reminder:set`: só para a janela do app, como o `theme:set`. */
export function reminderHandlers(
  win: Parameters<typeof isAppSender>[0],
  preference: Pick<ReturnType<typeof createReminderPreference>, "read" | "save">,
) {
  return {
    get(event: Parameters<typeof isAppSender>[1]) {
      if (!isAppSender(win, event)) return null;
      const { enabled, time } = preference.read();
      return { enabled, time };
    },
    set(event: Parameters<typeof isAppSender>[1], value: unknown): boolean {
      const setting = reminderSettingSchema.safeParse(value);
      if (!isAppSender(win, event) || !setting.success) return false;
      try {
        preference.save(setting.data);
        return true;
      } catch {
        return false;
      }
    },
  };
}
