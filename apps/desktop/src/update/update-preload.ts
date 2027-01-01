import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("tinoFolders", {
  openStudies: () => ipcRenderer.invoke("folders:studies").catch(() => false),
  openLogs: () => ipcRenderer.invoke("folders:logs").catch(() => false),
});

contextBridge.exposeInMainWorld("tinoTheme", {
  set: (preference: unknown) => ipcRenderer.invoke("theme:set", preference).catch(() => false),
});

contextBridge.exposeInMainWorld("tinoReminder", {
  get: () => ipcRenderer.invoke("reminder:get").catch(() => null),
  set: (setting: unknown) => ipcRenderer.invoke("reminder:set", setting).catch(() => false),
});

contextBridge.exposeInMainWorld("tinoUpdate", {
  getInfo: () => ipcRenderer.invoke("update:get-info"),
  checkForUpdates: () => ipcRenderer.invoke("update:check").catch(() => ({ state: "error" })),
  getStatus: () => ipcRenderer.invoke("update:get-status").catch(() => ({ state: "idle" })),
  restart: () => ipcRenderer.invoke("update:restart").catch(() => false),
});
