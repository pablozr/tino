import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("tinoUpdate", {
  getInfo: () => ipcRenderer.invoke("update:get-info"),
  checkForUpdates: () => ipcRenderer.invoke("update:check").catch(() => ({ state: "error" })),
  getStatus: () => ipcRenderer.invoke("update:get-status").catch(() => ({ state: "idle" })),
  restart: () => ipcRenderer.invoke("update:restart").catch(() => false),
});
