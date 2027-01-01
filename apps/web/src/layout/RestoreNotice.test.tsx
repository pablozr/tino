import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { settingsMessages } from "../settings/messages.ts";
import { RestoreNotice } from "./RestoreNotice.tsx";

it.each([
  ["pt", "não terminou", "Antes da restauração que parou", "Antes de restaurar"],
  ["en", "didn&#x27;t finish", "Before the restore that stopped", "Before restore"],
] as const)("em %s, avisa, diz onde está o que havia e leva às cópias", (language, title, copy, later) => {
  const html = renderToStaticMarkup(<LanguageContext value={language}><RestoreNotice /></LanguageContext>);
  expect(html).toContain('role="alert"');
  expect(html).toContain(title);
  expect(html).toContain(copy);
  expect(html).toContain(later);
  // O aviso cita os selos que a lista mostra.
  expect(settingsMessages[language].backups).toMatchObject({ beforeStopped: copy, beforeRestore: later });
  expect(html).toContain('href="#/configuracoes');
});
