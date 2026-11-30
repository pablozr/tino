/** `app://tino` não é um esquema especial para o `URL`: compara esquema e host, não `origin`. */
export function isInsideApp(target: string, appUrl: string): boolean {
  try {
    const a = new URL(target);
    const b = new URL(appUrl);
    return a.protocol === b.protocol && a.host === b.host;
  } catch {
    return false;
  }
}

/** Só `https:` sai do app, e só para o navegador padrão. */
export function isOpenableExternally(target: string): boolean {
  try {
    return new URL(target).protocol === "https:";
  } catch {
    return false;
  }
}
