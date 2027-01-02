import type { parseRoute } from "../app/routes.ts";

type Screen = ReturnType<typeof parseRoute>["screen"];

const pt = {
  // O nome de cada tela na faixa da janela; o menu usa os mesmos.
  screens: {
    today: "Agora",
    direction: "Rumo",
    settings: "Configurações",
    tutor: "Conversar",
    study: "Estudo",
    lesson: "Aula",
    review: "Revisão",
  } satisfies Record<Screen, string>,
  skip: "Pular para o conteúdo",
  nav: {
    label: "Principal",
    menu: "Menu",
    search: "Buscar ou ir para",
    boardPending: (count: number) => `${count} ${count === 1 ? "pendente" : "pendentes"}`,
    studies: "Estudos",
    createStudy: "Criar estudo",
    allArchived: "Todos os seus estudos estão arquivados.",
    noStudies: "Seus estudos aparecem aqui quando você escolhe um assunto na conversa.",
    showLess: "Mostrar menos",
    showMore: (count: number) => `Mais ${count} estudos`,
    archived: (count: number) => `Arquivados · ${count}`,
    reconnecting: "Reconectando ao servidor",
  },
  course: {
    // O nome lido pelo Narrador: "Sistemas distribuídos, 3 de 5 aulas, há 3 dias".
    lessonsDone: (done: number, total: number) => `${done} de ${total} ${total === 1 ? "aula" : "aulas"}`,
    // O título do curso entra ao lado, com o próprio idioma (card 364).
    optionsPrefix: "Opções de",
    archive: "Arquivar",
    unarchive: "Desarquivar",
  },
  env: {
    keyIgnored: "Uma chave da API estava definida no ambiente. O Tino a ignora e usa a sua assinatura.",
    otherSource: (source: string) => `O orientador não está usando a sua assinatura. O acesso veio de: ${source}.`,
  },
  server: {
    title: "Sem resposta do servidor",
    body: (port: number | null) =>
      `O Tino não consegue falar com ${port === null ? "o servidor" : `o servidor na porta ${port}`}. Outro programa pode estar usando essa porta.`,
    desktopHint: "No ícone do Tino na bandeja, perto do relógio, escolha Tentar religar o servidor.",
    browserHint: "Confira se o servidor está rodando.",
  },
  update: {
    ready: "Nova versão do Tino pronta",
    body: "O Tino fecha e abre de novo, já atualizado. Texto que você ainda não enviou se perde.",
    now: "Atualizar agora",
    updating: "Atualizando…",
    later: "Depois",
    notes: "Ver notas da versão",
    restartFailed:
      "Não deu para atualizar agora. Se o Tino estiver respondendo ou salvando algo, espere terminar e tente de novo.",
    available: (version: string) => `Versão ${version} disponível.`,
    download: "Baixar na página da versão",
    engineTitle: (name: string) => `Nova versão do ${name}`,
    engineBody: (installed: string, latest: string) => `Da ${installed} para a ${latest}. Se ele estiver aberto em um terminal, feche antes.`,
    engineFailed: "Não deu para atualizar. Feche o que estiver usando essa ferramenta e tente de novo.",
    engineDone: (name: string) => `${name} atualizado.`,
  },
  privacy: {
    title: "Privacidade",
    local: "Seus estudos ficam neste computador, na pasta dos estudos.",
    sent: "O orientador, a correção e a criação de aulas enviam ao Claude o que a tarefa precisa: sua mensagem, trechos do estudo e do progresso e suas respostas. No piloto, se você escolher o Codex, o chat envia isso ao Codex, e não ao Claude.",
    web: "A pesquisa, o título dos links guardados e a escrita de aulas sobre assuntos que mudam, como leis e preços, acessam a web. Em Rumo, só o resumo que você confere antes é usado na pesquisa, nunca o seu perfil.",
    fullMap: "Ver o mapa completo",
    fullMapUrl: "https://github.com/pablozr/tino/blob/main/docs/mapa-privacidade.md",
  },
  newerFiles: {
    title: "Atualize o Tino para ver todos os seus estudos",
    body: (count: number) =>
      `${count === 1 ? "Este arquivo foi escrito" : "Estes arquivos foram escritos"} por uma versão mais nova do Tino. Esta versão não mostra o que há neles, não os altera e não consegue salvar nada neles.`,
    hint: "Atualize o Tino antes de continuar estudando.",
    filesLabel: "Arquivos de uma versão mais nova",
    dismiss: "Entendi",
  },
  vaultIssues: {
    title: "Alguns arquivos dos seus estudos não puderam ser lidos",
    body: (count: number) =>
      count === 1
        ? "O Tino encontrou 1 arquivo com problema na pasta dos estudos e continuou com o restante, sem apagar nada. O original foi preservado; arquivos quebrados podem ter sido renomeados com .invalid- no nome."
        : `O Tino encontrou ${count} arquivos com problema na pasta dos estudos e continuou com o restante, sem apagar nada. Os originais foram preservados; arquivos quebrados podem ter sido renomeados com .invalid- no nome.`,
    hint: "Para recuperar o conteúdo, abra a pasta dos estudos e corrija ou troque o arquivo. Se preferir, é só continuar.",
    filesLabel: "Arquivos com problema",
    openStudies: "Abrir pasta dos estudos",
    dismiss: "Continuar",
  },
  restore: {
    title: "Uma restauração dos seus estudos não terminou",
    body: "Alguns arquivos podem ser da cópia e outros de antes. Nada foi apagado: a cópia marcada \"Antes da restauração que parou\" é de antes da primeira tentativa, e o que você estudou depois dela está na cópia \"Antes de restaurar\" mais recente. Se nenhuma estiver marcada, escolha pela data. Restaurar qualquer cópia por inteiro também resolve.",
    open: "Ver cópias nas configurações",
  },
  now: "agora",
  yesterday: "ontem",
  // Forma curta da barra lateral, com as unidades abreviadas para não cortar o nome do curso.
  ago: {
    minutes: (count: number) => `há ${count} min`,
    hours: (count: number) => `há ${count} h`,
    days: (count: number) => `há ${count} d`,
    weeks: (count: number) => `há ${count} sem`,
    months: (count: number) => (count === 1 ? "há 1 mês" : `há ${count} meses`),
  },
  // Forma por extenso, para o leitor de tela.
  spokenAgo: {
    minutes: (count: number) => (count === 1 ? "há 1 minuto" : `há ${count} minutos`),
    hours: (count: number) => (count === 1 ? "há 1 hora" : `há ${count} horas`),
    days: (count: number) => (count === 1 ? "há 1 dia" : `há ${count} dias`),
    weeks: (count: number) => (count === 1 ? "há 1 semana" : `há ${count} semanas`),
    months: (count: number) => (count === 1 ? "há 1 mês" : `há ${count} meses`),
  },
};

const en: typeof pt = {
  screens: {
    today: "Now",
    direction: "Direction",
    settings: "Settings",
    tutor: "Chat",
    study: "Course",
    lesson: "Lesson",
    review: "Review",
  },
  skip: "Skip to content",
  nav: {
    label: "Main",
    menu: "Menu",
    search: "Search or go to",
    boardPending: (count) => `${count} pending`,
    studies: "Courses",
    createStudy: "Create a course",
    allArchived: "All your courses are archived.",
    noStudies: "Your courses show up here when you choose a subject in the chat.",
    showLess: "Show less",
    showMore: (count) => `${count} more ${count === 1 ? "course" : "courses"}`,
    archived: (count) => `Archived · ${count}`,
    reconnecting: "Reconnecting to the server",
  },
  course: {
    lessonsDone: (done, total) => `${done} of ${total} ${total === 1 ? "lesson" : "lessons"}`,
    optionsPrefix: "Options for",
    archive: "Archive",
    unarchive: "Unarchive",
  },
  env: {
    keyIgnored: "An API key was set in the environment. Tino ignores it and uses your subscription.",
    otherSource: (source) => `The tutor isn't using your subscription. Access came from: ${source}.`,
  },
  server: {
    title: "The server isn't responding",
    body: (port) =>
      `Tino can't reach ${port === null ? "the server" : `the server on port ${port}`}. Another program may be using that port.`,
    desktopHint: "On the Tino icon in the tray, near the clock, choose Try to reconnect the server.",
    browserHint: "Check that the server is running.",
  },
  update: {
    ready: "A new version of Tino is ready",
    body: "Tino closes and opens again, already updated. Any text you haven't sent is lost.",
    now: "Update now",
    updating: "Updating…",
    later: "Later",
    notes: "See release notes",
    restartFailed: "Couldn't update right now. If Tino is replying or saving something, wait for it to finish and try again.",
    available: (version) => `Version ${version} is available.`,
    download: "Download it from the release page",
    engineTitle: (name) => `New version of ${name}`,
    engineBody: (installed, latest) => `From ${installed} to ${latest}. If it's open in a terminal, close it first.`,
    engineFailed: "Couldn't update. Close whatever is using this tool and try again.",
    engineDone: (name) => `${name} updated.`,
  },
  privacy: {
    title: "Privacy",
    local: "Your courses stay on this computer, in the courses folder.",
    sent: "The tutor, grading and lesson writing send Claude what the task needs: your message, parts of your course and progress, and your answers. In the pilot, if you choose Codex, the chat sends this to Codex instead of Claude.",
    web: "Research, the titles of saved links and writing lessons on topics that change, such as laws and prices, use the web. In Direction, only the summary you check first is used for research, never your profile.",
    fullMap: "See the full map",
    fullMapUrl: "https://github.com/pablozr/tino/blob/main/docs/privacy-map.md",
  },
  newerFiles: {
    title: "Update Tino to see all your courses",
    body: (count: number) =>
      `${count === 1 ? "This file was" : "These files were"} written by a newer version of Tino. This version doesn't show what is in ${count === 1 ? "it" : "them"}, doesn't change ${count === 1 ? "it" : "them"} and can't save anything there.`,
    hint: "Update Tino before you keep studying.",
    filesLabel: "Files from a newer version",
    dismiss: "Got it",
  },
  vaultIssues: {
    title: "Some files in your courses folder could not be read",
    body: (count: number) =>
      count === 1
        ? "Tino found 1 file with a problem in the courses folder and continued with the rest, without deleting anything. The original was kept; broken files may have been renamed with .invalid- in the name."
        : `Tino found ${count} files with problems in the courses folder and continued with the rest, without deleting anything. The originals were kept; broken files may have been renamed with .invalid- in the name.`,
    hint: "To recover the content, open the courses folder and fix or replace the file. If you prefer, just continue.",
    filesLabel: "Files with problems",
    openStudies: "Open courses folder",
    dismiss: "Continue",
  },
  restore: {
    title: "A restore of your courses didn't finish",
    body: "Some files may come from the copy and others from before. Nothing was deleted: the copy marked \"Before the restore that stopped\" is from before the first attempt, and anything you studied after it is in the latest \"Before restore\" copy. If none is marked, choose by date. Fully restoring any copy also fixes it.",
    open: "See copies in settings",
  },
  now: "just now",
  yesterday: "yesterday",
  ago: {
    minutes: (count) => `${count} min ago`,
    hours: (count) => `${count} h ago`,
    days: (count) => `${count} d ago`,
    weeks: (count) => `${count} wk ago`,
    months: (count) => `${count} mo ago`,
  },
  spokenAgo: {
    minutes: (count) => (count === 1 ? "1 minute ago" : `${count} minutes ago`),
    hours: (count) => (count === 1 ? "1 hour ago" : `${count} hours ago`),
    days: (count) => (count === 1 ? "1 day ago" : `${count} days ago`),
    weeks: (count) => (count === 1 ? "1 week ago" : `${count} weeks ago`),
    months: (count) => (count === 1 ? "1 month ago" : `${count} months ago`),
  },
};

export const layoutMessages = { pt, en };
