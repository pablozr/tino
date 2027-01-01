import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { RestoreNotice } from "./RestoreNotice.tsx";

it.each([
  ["pt", "não terminou", "antes de restaurar"],
  ["en", "didn&#x27;t finish", "before restore"],
] as const)("em %s, avisa, diz onde está o que havia e leva às cópias", (language, title, copy) => {
  const html = renderToStaticMarkup(<LanguageContext value={language}><RestoreNotice /></LanguageContext>);
  expect(html).toContain('role="alert"');
  expect(html).toContain(title);
  expect(html).toContain(copy);
  expect(html).toContain('href="#/configuracoes');
});
