import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };
const opensServer = /packages\/server\/src\/main\.ts|electron apps\/desktop/;
const isolated = [
  /--engine-preference-dir \.cache\/\S+/,
  /--log-dir (?:\.cache\/\S+|\.logs\b)/,
  /--index-file \.cache\/\S+/,
];

// O servidor grava o idioma já na primeira abertura e cria o SQLite e os logs. Sem pastas próprias, o desenvolvimento gravaria em %LOCALAPPDATA%\Tino.
test("os comandos de desenvolvimento não usam as preferências, os logs nem o índice do Tino instalado", () => {
  // `start` é o uso de verdade pelo repositório: ali a pasta padrão é a certa.
  const development = Object.entries(scripts).filter(([name, command]) => name !== "start" && opensServer.test(command));
  assert.deepEqual(development.map(([name]) => name).sort(), ["desktop", "dev", "dev:fake", "dev:sample"]);
  for (const [name, command] of development) {
    for (const pattern of isolated) assert.match(command, pattern, `npm run ${name}`);
  }
});

test("a demonstração documentada usa pastas próprias para preferências, logs e índice", () => {
  const guide = readFileSync(join(root, "docs", "demo-cofre-exemplo.md"), "utf8");
  const commands = guide.split(/\r?\n/).filter((line) => line.startsWith("node packages/server/src/main.ts"));
  assert.ok(commands.length > 0);
  for (const command of commands) {
    for (const pattern of isolated) assert.match(command, pattern);
  }
});

// O Electron do Windows ignora APPDATA ao escolher a pasta do perfil e só lê a opção com "=": sem ela, o ensaio abriria o perfil do Tino instalado.
test("o ensaio do zip portátil abre o app só com pastas temporárias", () => {
  const smoke = readFileSync(join(root, "scripts", "smoke-portable-update.ts"), "utf8");
  for (const option of ["--data-dir", "--log-dir", "--index-file", "--engine-preference-dir"]) {
    assert.match(smoke, new RegExp(`"${option}", join\\(dir, "`), option);
  }
  assert.match(smoke, /const profile = join\(dir, "profile"\);/);
  assert.match(smoke, /`--user-data-dir=\$\{join\(profile, "electron"\)\}`/);
});

test("os ensaios do app instalado abrem o app com perfil temporário", () => {
  const language = readFileSync(join(root, "scripts", "smoke-update-language.ts"), "utf8");
  assert.match(language, /`--user-data-dir=\$\{join\(caseDir, "electron"\)\}`/);
  const installer = readFileSync(join(root, "scripts", "smoke-installer-update.ts"), "utf8");
  assert.match(installer, /`--user-data-dir=\$\{join\(testDir, "electron"\)\}`/);
});
