const { copyFileSync } = require("node:fs");
const { join } = require("node:path");

/**
 * O electron-builder grava ícone e metadados no binário, o que muda o hash do arquivo. Sem assinatura,
 * o Smart App Control recusa esse executável novo (`0x800711C7`); o `electron.exe` original tem hash
 * conhecido e roda. Trocar o binário empacotado pelo original mantém o app executável com o SAC ligado,
 * ao custo do ícone e da descrição do Electron nas propriedades do arquivo. Janela, bandeja e o nome
 * Tino continuam vindo do app.
 */
module.exports = async function keepElectronExecutable(context) {
  if (context.electronPlatformName !== "win32") return;
  const electronExe = require("electron");
  const target = join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  copyFileSync(electronExe, target);
};
