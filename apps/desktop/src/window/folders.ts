import { stat } from "node:fs/promises";

type WindowSource = { isDestroyed(): boolean; webContents: { mainFrame: object } };
type Sender = { sender: { mainFrame: object }; senderFrame: { url: string } | null };

export function isAppSender(win: WindowSource, event: Sender): boolean {
  const frame = event.senderFrame;
  if (win.isDestroyed() || event.sender !== win.webContents || !frame || frame !== event.sender.mainFrame) return false;
  const url = URL.parse(frame.url);
  return url?.protocol === "app:" && url.host === "tino" && url.pathname === "/index.html";
}

/** O caminho vem da configuração da casca. Nunca entregue um arquivo ao aplicativo associado. */
export function folderHandler(win: WindowSource, path: string, openPath: (path: string) => Promise<string>) {
  return async (event: Sender, ...args: unknown[]): Promise<boolean> => {
    if (args.length || !isAppSender(win, event)) return false;
    try {
      if (!(await stat(path)).isDirectory()) return false;
      return (await openPath(path)) === "";
    } catch {
      return false;
    }
  };
}
