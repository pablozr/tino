import { execFile } from "node:child_process";
import { join } from "node:path";

// A primeira inicialização do PowerShell no runner pode passar de 5 s.
const DPAPI_TIMEOUT_MS = 15_000;

const commands = {
  seal: "[Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)",
  unseal: "[Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)",
};

/** DPAPI protege a credencial para a conta Windows atual, sem passá-la nos argumentos do processo. */
export function desktopCredential(operation: keyof typeof commands, input: string): Promise<string> {
  if (process.platform !== "win32" || !process.env.SystemRoot) {
    return Promise.reject(new Error("O credenciamento do Desktop requer Windows."));
  }
  const powershell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const script = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Security
    $bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())
    [Console]::Write([Convert]::ToBase64String(${commands[operation]}))
  `;
  return new Promise((resolve, reject) => {
    const child = execFile(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
      windowsHide: true, timeout: DPAPI_TIMEOUT_MS, maxBuffer: 8192,
    }, (error, stdout) => {
      if (error?.killed) {
        reject(new Error("A proteção da credencial do Desktop foi interrompida antes de concluir (limite de 15 s)."));
      } else if (error || !stdout) {
        reject(new Error("A proteção da credencial do Desktop falhou para esta conta do Windows."));
      } else {
        resolve(stdout);
      }
    });
    child.stdin!.on("error", () => {});
    child.stdin!.end(input);
  });
}
