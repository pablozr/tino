import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { settingsMessages } from "../settings/messages.ts";
import { RestoreNotice } from "./RestoreNotice.tsx";

it.each([
  ["pt", "não terminou", "Antes da restauração que parou"],
  ["en", "didn&#x27;t finish", "Before the restore that stopped"],
] as const)("em %s, avisa, diz onde está o que havia e leva às cópias", (language, title, copy) => {
  const html = renderToStaticMarkup(<LanguageContext value={language}><RestoreNotice /></LanguageContext>);
  expect(html).toContain('role="alert"');
  expect(html).toContain(title);
  expect(html).toContain(copy);
  // O aviso cita o selo que a lista mostra.
  expect(settingsMessages[language].backups.beforeStopped).toBe(copy);
  expect(html).toContain('href="#/configuracoes');
});
