import { contextBridge } from "electron";

// O bloqueio de rede fica na sessão do ensaio. Informe o mesmo estado à interface antes da montagem.
contextBridge.executeInMainWorld({
  func: () => { Object.defineProperty(globalThis.navigator, "onLine", { value: false }); },
});
