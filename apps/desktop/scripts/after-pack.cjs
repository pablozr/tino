const { copyFileSync } = require("node:fs");
const { join } = require("node:path");

/**
 * Só no pacote portátil (zip): o electron-builder grava ícone e metadados no binário, o que muda o hash.
 * Sem assinatura, o Smart App Control recusa esse executável novo (`0x800711C7`); o `electron.exe`
 * original tem hash conhecido e roda. No NSIS a troca não acontece, para o instalador manter o ícone
 * e os metadados do app; ele já depende de assinatura para rodar com o SAC ligado.
 */
module.exports = async function keepElectronExecutable(context) {
  if (context.electronPlatformName !== "win32") return;
  if (!context.targets.some((target) => target.name === "zip")) return;
  const electronExe = require("electron");
  const target = join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  copyFileSync(electronExe, target);
};
