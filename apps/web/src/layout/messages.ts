const pt = {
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
