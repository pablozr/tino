const pt = {
  htmlLang: "pt-BR",
  opening: "Abrindo o Tino\u2026",
  startupFailed: "O Tino n\u00e3o conseguiu iniciar o servidor local",
  portBusy: (port: number) => `A porta ${port} est\u00e1 ocupada. Feche o programa que est\u00e1 usando essa porta e tente de novo.`,
  serverCrashed: "Tente de novo. Se o problema continuar, feche o Tino pelo \u00edcone perto do rel\u00f3gio e abra o aplicativo novamente.",
  tryAgain: "Tentar de novo",
  missingWebTitle: "O Tino n\u00e3o encontrou a interface",
  missingWebPackaged: "A instala\u00e7\u00e3o do Tino est\u00e1 incompleta. Instale de novo.",
  missingWebDev: "Rode <code>npm run build -w @tino/web</code> e abra de novo.",
  missingWebFolder: "Pasta procurada:",
};

const en: typeof pt = {
  htmlLang: "en-US",
  opening: "Opening Tino.",
  startupFailed: "Tino couldn't start the local server",
  portBusy: (port) => `Port ${port} is in use. Close the program using that port and try again.`,
  serverCrashed: "Try again. If the problem continues, choose Quit on the Tino icon near the clock and open the app again.",
  tryAgain: "Try again",
  missingWebTitle: "Tino couldn't find the interface",
  missingWebPackaged: "The Tino installation is incomplete. Install it again.",
  missingWebDev: "Run <code>npm run build -w @tino/web</code> and open it again.",
  missingWebFolder: "Folder searched:",
};

export const windowMessages = { pt, en };
