import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { useMessages } from "../language/language.ts";
import { settingsMessages } from "./messages.ts";
import styles from "./SettingsScreen.module.css";

const settingSchema = z.object({ enabled: z.boolean(), time: z.string().regex(/^\d{2}:\d{2}$/) });
type Setting = z.infer<typeof settingSchema>;
type Bridge = { get(): Promise<unknown>; set(setting: Setting): Promise<unknown> };

/** Lembrete diário: só no app de desktop, que guarda a escolha e mostra o aviso. */
export function ReminderSection() {
  const text = useMessages(settingsMessages).reminder;
  const id = useId();
  const bridge = (globalThis as { tinoReminder?: Bridge }).tinoReminder;
  const [setting, setSetting] = useState<Setting | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void bridge?.get().then((value) => {
      if (active) setSetting(settingSchema.safeParse(value).data ?? null);
    }).catch(() => {});
    return () => { active = false; };
  }, [bridge]);

  if (!bridge || !setting) return null;

  async function save(next: Setting) {
    const previous = setting;
    setSetting(next);
    setFailed(false);
    try {
      z.literal(true).parse(await bridge!.set(next));
    } catch {
      setSetting(previous);
      setFailed(true);
    }
  }

  return (
    <section className={styles.section} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={styles.sectionTitle}>{text.title}</h2>
      <p className={styles.lead}>{text.lead}</p>
      <div className={styles.languages}>
        <label className={styles.language}>
          <input type="checkbox" checked={setting.enabled} onChange={(event) => void save({ ...setting, enabled: event.target.checked })} />
          {text.enable}
        </label>
        <label className={styles.language}>
          {text.time}
          {/* Um campo apagado pela metade não é salvo. */}
          <input type="time" value={setting.time} onChange={(event) => { if (event.target.value) void save({ ...setting, time: event.target.value }); }} />
        </label>
      </div>
      {failed ? <p role="alert" className={styles.note}>{text.saveError}</p> : null}
    </section>
  );
}
