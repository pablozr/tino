import { type ChangeEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import churchThumb from "../appearance/art/church-thumb.webp";
import hokusaiThumb from "../appearance/art/hokusai-thumb.webp";
import monetThumb from "../appearance/art/monet-thumb.webp";
import pourvilleThumb from "../appearance/art/pourville-thumb.webp";
import serraDarkThumb from "../appearance/art/serra-dark-thumb.webp";
import serraLightThumb from "../appearance/art/serra-light-thumb.webp";
import { removeOwnImage, setBackdrop, setOwnImage, useBackdrop } from "../appearance/backdrop.ts";
import { readOwnImage } from "../appearance/own-image.ts";
import { currentTheme, subscribeTheme } from "../appearance/theme.ts";
import { useMessages } from "../language/language.ts";
import { Button } from "../ui/Button.tsx";
import styles from "./AppearanceSection.module.css";
import { settingsMessages } from "./messages.ts";
import shared from "./SettingsScreen.module.css";

/** Galeria do fundo: a serra, as pinturas, a imagem do usuário e "Sem fundo". */
export function BackdropPicker() {
  const text = useMessages(settingsMessages).appearance;
  const { choice, own } = useBackdrop();
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, () => "dark" as const);
  const [failed, setFailed] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const id = useId();
  const options = [
    { value: "serra", thumb: theme === "light" ? serraLightThumb : serraDarkThumb, by: null },
    { value: "church", thumb: churchThumb, by: text.by.church },
    { value: "hokusai", thumb: hokusaiThumb, by: text.by.hokusai },
    { value: "monet", thumb: monetThumb, by: text.by.monet },
    { value: "pourville", thumb: pourvilleThumb, by: text.by.pourville },
    ...(own ? [{ value: "own" as const, thumb: own, by: null }] : []),
    { value: "none", thumb: null, by: null },
  ] as const;

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const picked = input.files?.[0];
    if (!picked) return;
    try {
      setOwnImage(await readOwnImage(picked));
      setFailed(false);
    } catch {
      // Arquivo que não é imagem, formato que o navegador não abre ou falta de espaço: o fundo atual continua.
      setFailed(true);
    }
    // Limpo, o campo avisa de novo se a pessoa escolher o mesmo arquivo.
    input.value = "";
  }

  return (
    <div className={styles.group}>
      <h3 id={`${id}-title`} className={styles.groupTitle}>{text.backdrop}</h3>
      <p className={shared.lead}>{text.backdropLead}</p>
      <div role="radiogroup" aria-labelledby={`${id}-title`} className={styles.options}>
        {options.map(({ value, thumb, by }) => (
          <label key={value} className={styles.option}>
            <input type="radio" name={`${id}-backdrop`} value={value} checked={choice === value} onChange={() => setBackdrop(value)} />
            {thumb ? <img src={thumb} alt="" className={styles.picture} /> : <span className={`${styles.picture} ${styles.plain}`} aria-hidden="true" />}
            <span>
              {text[value]}
              {by ? <span className={`${styles.by} ${styles.painter}`}> {by}</span> : null}
            </span>
          </label>
        ))}
      </div>
      <div className={styles.own}>
        <input ref={file} type="file" accept="image/*" hidden aria-label={text.upload} onChange={(event) => void pick(event)} />
        <Button variant="outline" onClick={() => file.current?.click()}>{own ? text.replace : text.upload}</Button>
        {own ? <Button onClick={removeOwnImage}>{text.remove}</Button> : null}
        <span className={styles.by}>{text.privacy}</span>
      </div>
      {failed ? <p role="alert" className={styles.error}>{text.imageError}</p> : null}
    </div>
  );
}
