const pt = {
  title: "Configurações",
  language: {
    title: "Idioma",
    saveError: "Não deu para trocar o idioma. Tente de novo.",
  },
  providers: {
    title: "Provedores",
    lead: "O provedor é o serviço de IA que responde no tino. Conectar é só fazer login na sua conta: o tino não pede nem guarda senha.",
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
      claude: "Instale o Claude Code no computador.",
      codex: "Instale o Codex CLI no computador.",
    },
    openTerminal: "Abra o Terminal.",
    // O comando de login aparece entre as duas partes: "Execute `codex login` e entre com a sua conta do ChatGPT."
    run: "Execute",
    signIn: {
      claude: "e entre com a conta da sua assinatura do Claude.",
      codex: "e entre com a sua conta do ChatGPT.",
    },
    comeBack: "Volte aqui e confira o login.",
    unknownNote: "Não deu para conferir o login agora. Você pode enviar; se a resposta falhar, confira o login.",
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
      claude: "Install Claude Code on your computer.",
      codex: "Install the Codex CLI on your computer.",
    },
    openTerminal: "Open Terminal.",
    run: "Run",
    signIn: {
      claude: "and sign in with your Claude subscription account.",
      codex: "and sign in with your ChatGPT account.",
    },
    comeBack: "Come back here and check your sign-in.",
    unknownNote: "Couldn't check your sign-in right now. You can send; if the reply fails, check your sign-in.",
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
};

export const settingsMessages = { pt, en };
