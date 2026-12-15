const pt = {
  yesterdayAt: (clock: string) => `ontem, ${clock}`,
};

const en: typeof pt = {
  yesterdayAt: (clock) => `yesterday, ${clock}`,
};

export const tutorMessages = { pt, en };
