const pt = {
  title: "Hora de relembrar",
  body: (cards: number, minutes: number) =>
    `${cards === 1 ? "1 cartão espera" : `${cards} cartões esperam`} por você, ${minutes === 1 ? "cerca de 1 minuto" : `uns ${minutes} minutos`}.`,
};

const en: typeof pt = {
  title: "Time to recall",
  body: (cards, minutes) =>
    `${cards === 1 ? "1 card is" : `${cards} cards are`} waiting for you, about ${minutes === 1 ? "1 minute" : `${minutes} minutes`}.`,
};

export const reminderMessages = { pt, en };
