import { z } from "zod";
import { localDay } from "./should-remind";

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

// Só o que o lembrete lê das respostas; a casca não importa pacotes do monorepo.
const todaySchema = z.object({
  session: z.object({
    items: z.array(z.object({
      kind: z.string(),
      status: z.string(),
      cards: z.array(z.object({ kind: z.string(), status: z.string() })).optional(),
    })),
  }).nullable(),
  andamento: z.object({ last14: z.array(z.boolean()) }),
  nextReview: z.object({ date: z.iso.date(), cards: z.number().int().min(1) }).nullable().optional(),
  nextStep: z.object({ now: z.object({ kind: z.string() }), then: z.object({ kind: z.string() }).nullable() }).optional(),
});
const routineSchema = z.object({
  routine: z.object({ days: z.array(z.object({ weekday: z.number().int().min(0).max(6), time: z.string().nullable() })) }),
});
const overviewSchema = z.object({ courses: z.array(z.object({ lastActivityAt: z.iso.datetime({ offset: true }).nullable() })) });

const LESSON_STEPS = ["continue_lesson", "revisit_lesson", "start_lesson", "prepare_lesson"];

async function get<T>(fetch: Fetch, port: number, path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return schema.parse(await response.json());
}

/** Os dias da rotina; vazio sem rotina ou com o arquivo inválido. Rejeita se o servidor não respondeu o esperado. */
export async function readRoutineDays(fetch: Fetch, port: number) {
  return (await get(fetch, port, "/api/routine", routineSchema)).routine.days;
}

/**
 * Lê o dia em duas rotas `GET`, que só leem arquivos. Quem monta a sessão é `POST /api/today/ensure`, que o lembrete
 * nunca chama. `null` se o servidor não respondeu o esperado.
 */
export async function readStudyState(fetch: Fetch, port: number, now: Date): Promise<{ pending: number; minutes: number; lesson: boolean; studiedToday: boolean } | null> {
  try {
    const [today, overview] = await Promise.all([get(fetch, port, "/api/today", todaySchema), get(fetch, port, "/api/overview", overviewSchema)]);
    const day = localDay(now);
    const cards = today.session?.items.flatMap((item) => item.cards?.map((card) => ({ ...card, open: item.status === "pending" })) ?? []) ?? [];
    const waiting = cards.filter((card) => card.open && card.status === "pending");
    // Sem a sessão de hoje montada, vale a contagem do que vence até hoje, a 1 minuto por cartão.
    const due = today.nextReview && today.nextReview.date <= day ? today.nextReview.cards : 0;
    return {
      pending: today.session ? waiting.length : due,
      // Os mesmos minutos por cartão da sessão do servidor.
      minutes: today.session ? waiting.reduce((sum, card) => sum + (card.kind === "texto" ? 2 : 1), 0) : due,
      lesson: [today.nextStep?.now, today.nextStep?.then].some((step) => step != null && LESSON_STEPS.includes(step.kind)),
      // A sessão não registra aula concluída por fora dela; a atividade do curso, sim.
      studiedToday: today.andamento.last14.at(-1) === true
        || cards.some((card) => card.status === "answered")
        || overview.courses.some(({ lastActivityAt }) => lastActivityAt !== null && localDay(new Date(lastActivityAt)) === day),
    };
  } catch {
    return null;
  }
}
