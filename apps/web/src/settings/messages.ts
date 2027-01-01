const pt = {
  title: "Configurações",
  language: {
    title: "Idioma",
    saveError: "Não deu para trocar o idioma. Tente de novo.",
  },
  providers: {
    title: "Provedores",
    lead: "O provedor é o serviço de IA que responde no Tino. Conectar é só fazer login na sua conta: o Tino não pede nem guarda senha.",
    soon: "Em breve",
    // Textos curtos de cada estado do login, no selo do cartão.
    status: {
      conferindo: "Conferindo o login…",
      naoInstalado: "Não instalado",
      desconectado: "Não conectado",
      desconhecido: "Login não confirmado",
    },
    connected: {
      claude: "Conectado, pela sua assinatura",
      codex: "Conectado, pela sua assinatura do ChatGPT",
    },
    install: {
      claude: "Instale o Claude Code no computador. No PowerShell, execute irm https://claude.ai/install.ps1 | iex.",
      codex: "Instale o Codex CLI no computador.",
    },
    // O comando do Codex que o servidor informa é de PowerShell (card 382).
    openTerminal: { claude: "Abra o Terminal.", codex: "Abra o PowerShell." },
    // O comando de login aparece entre as duas partes: "Execute `claude auth login` e entre com a conta da sua assinatura do Claude."
    run: "Execute",
    signIn: {
      claude: "e entre com a conta da sua assinatura do Claude.",
      codex: "e entre com a sua conta do ChatGPT.",
    },
    comeBack: "Volte aqui e confira o login.",
    // Aviso das telas que dependem do orientador quando o Claude Code ainda não está pronto (card 395).
    notice: {
      install: "O Claude Code não está instalado neste computador. Para instalar, execute no PowerShell irm https://claude.ai/install.ps1 | iex, rode claude auth login e entre na sua conta para usar o orientador.",
      connect: "O Claude ainda não está conectado. Entre na sua conta para usar o orientador.",
      action: "Ver como conectar",
    },
    unknownNote: "Não deu para conferir o login agora. Você pode enviar; se a resposta falhar, confira o login.",
    copyCommand: "Copiar o comando",
    commandCopied: "Comando copiado",
    copyFailed: "Não deu para copiar. Selecione o texto e copie à mão.",
    check: "Conferir login",
    checking: "Conferindo…",
    // O que o leitor de tela ouve depois de conferir o login.
    checkResult: {
      conferindo: (name: string) => `Conferindo o login do ${name}…`,
      naoInstalado: (name: string) => `O ${name} não está instalado neste computador.`,
      desconectado: (name: string) => `O ${name} ainda não está conectado.`,
      desconhecido: (name: string) => `Não deu para confirmar o login do ${name}.`,
      conectado: (name: string) => `${name} conectado.`,
    },
  },
  backups: {
    title: "Cópias de segurança",
    lead: "O Tino guarda uma cópia dos seus estudos por dia. As cópias ficam neste computador: não protegem contra perda do disco.",
    empty: "Nenhuma cópia ainda.",
    loadError: "Não deu para ler as cópias.",
    beforeRestore: "Antes de restaurar",
    restore: "Restaurar",
    restoreOf: (when: string) => `Restaurar a cópia de ${when}`,
    confirm: "Os arquivos voltam a ser como nesta cópia. O que foi criado depois continua lá, e o estado atual é guardado antes.",
    confirmButton: "Sim, restaurar",
    cancel: "Cancelar",
    restoring: "Restaurando…",
    done: "Cópia restaurada.",
    failed: {
      disk_full: "A cópia de hoje não foi feita: o disco está cheio.",
      blocked: "A cópia de hoje não foi feita: um arquivo está em uso ou sem permissão.",
      unknown: "A cópia de hoje não foi feita. Os detalhes estão no registro do app.",
    },
  },
  about: {
    title: "Sobre",
    portable: "Zip portátil",
    installed: "Instalador",
    check: "Procurar atualização",
    result: {
      checking: "Procurando atualização…",
      idle: "O Tino está em dia.",
      downloading: "Baixando atualização…",
      ready: "Atualização pronta. Para instalar, escolha Sair no ícone do Tino perto do relógio, com esta tela aberta.",
      error: "Não foi possível procurar uma atualização. Tente de novo.",
    },
    available: (version: string) => `Versão ${version} disponível.`,
    download: "Baixar na página da versão",
    openStudies: "Abrir pasta dos estudos",
    openLogs: "Abrir pasta de logs",
    folderFailed: "Não foi possível abrir a pasta. Tente de novo.",
  },
};

const en: typeof pt = {
  title: "Settings",
  language: {
    title: "Language",
    saveError: "Couldn't change the language. Try again.",
  },
  providers: {
    title: "Providers",
    lead: "The provider is the AI service that answers in Tino. To connect, just sign in to your account: Tino never asks for or stores your password.",
    soon: "Coming soon",
    status: {
      conferindo: "Checking your sign-in…",
      naoInstalado: "Not installed",
      desconectado: "Not connected",
      desconhecido: "Sign-in not confirmed",
    },
    connected: {
      claude: "Connected with your subscription",
      codex: "Connected with your ChatGPT subscription",
    },
    install: {
      claude: "Install Claude Code on your computer. In PowerShell, run irm https://claude.ai/install.ps1 | iex.",
      codex: "Install the Codex CLI on your computer.",
    },
    openTerminal: { claude: "Open Terminal.", codex: "Open PowerShell." },
    run: "Run",
    signIn: {
      claude: "and sign in with your Claude subscription account.",
      codex: "and sign in with your ChatGPT account.",
    },
    comeBack: "Come back here and check your sign-in.",
    notice: {
      install: "Claude Code isn't installed on this computer. To install it, run irm https://claude.ai/install.ps1 | iex in PowerShell, run claude auth login and sign in to your account to use the tutor.",
      connect: "Claude isn't connected yet. Sign in to your account to use the tutor.",
      action: "See how to connect",
    },
    unknownNote: "Couldn't check your sign-in right now. You can send; if the reply fails, check your sign-in.",
    copyCommand: "Copy the command",
    commandCopied: "Command copied",
    copyFailed: "Couldn't copy. Select the text and copy it by hand.",
    check: "Check sign-in",
    checking: "Checking…",
    checkResult: {
      conferindo: (name) => `Checking your ${name} sign-in…`,
      naoInstalado: (name) => `${name} isn't installed on this computer.`,
      desconectado: (name) => `${name} isn't connected yet.`,
      desconhecido: (name) => `Couldn't confirm your ${name} sign-in.`,
      conectado: (name) => `${name} connected.`,
    },
  },
  backups: {
    title: "Backups",
    lead: "Tino keeps one copy of your studies per day. The copies stay on this computer: they don't protect against losing the disk.",
    empty: "No copies yet.",
    loadError: "Couldn't read the copies.",
    beforeRestore: "Before restore",
    restore: "Restore",
    restoreOf: (when) => `Restore the copy from ${when}`,
    confirm: "Files go back to how they were in this copy. Anything created later stays, and the current state is saved first.",
    confirmButton: "Yes, restore",
    cancel: "Cancel",
    restoring: "Restoring…",
    done: "Copy restored.",
    failed: {
      disk_full: "Today's copy wasn't made: the disk is full.",
      blocked: "Today's copy wasn't made: a file is in use or can't be accessed.",
      unknown: "Today's copy wasn't made. The details are in the app log.",
    },
  },
  about: {
    title: "About",
    portable: "Portable zip",
    installed: "Installer",
    check: "Check for updates",
    result: {
      checking: "Checking for updates…",
      idle: "Tino is up to date.",
      downloading: "Downloading the update…",
      ready: "Update ready. To install it, choose Quit on the Tino icon near the clock while this screen is open.",
      error: "Couldn't check for updates. Try again.",
    },
    available: (version) => `Version ${version} is available.`,
    download: "Download it from the release page",
    openStudies: "Open courses folder",
    openLogs: "Open logs folder",
    folderFailed: "Couldn't open the folder. Try again.",
  },
};

export const settingsMessages = { pt, en };
