import { z } from "zod";
import { localDay } from "./should-remind";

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
});
const overviewSchema = z.object({ courses: z.array(z.object({ lastActivityAt: z.iso.datetime({ offset: true }).nullable() })) });

export type StudyState = { pending: number; minutes: number; studiedToday: boolean };

/**
 * Lê o dia em duas rotas `GET`, que só leem arquivos. Quem gera a sessão com o orientador é `POST /api/today/ensure`,
 * que o lembrete nunca chama. `null` se o servidor não respondeu o esperado.
 */
export async function readStudyState(fetch: (url: string, init: RequestInit) => Promise<Response>, port: number, now: Date): Promise<StudyState | null> {
  async function get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return schema.parse(await response.json());
  }
  try {
    const [today, overview] = await Promise.all([get("/api/today", todaySchema), get("/api/overview", overviewSchema)]);
    const day = localDay(now);
    const cards = today.session?.items.flatMap((item) => item.cards?.map((card) => ({ ...card, open: item.status === "pending" })) ?? []) ?? [];
    const waiting = cards.filter((card) => card.open && card.status === "pending");
    // Sem a sessão de hoje montada, vale a contagem do que vence até hoje, a 1 minuto por cartão.
    const due = today.nextReview && today.nextReview.date <= day ? today.nextReview.cards : 0;
    return {
      pending: today.session ? waiting.length : due,
      // Os mesmos minutos por cartão da sessão do servidor.
      minutes: today.session ? waiting.reduce((sum, card) => sum + (card.kind === "texto" ? 2 : 1), 0) : due,
      // A sessão não registra aula concluída por fora dela; a atividade do curso, sim.
      studiedToday: today.andamento.last14.at(-1) === true
        || cards.some((card) => card.status === "answered")
        || overview.courses.some(({ lastActivityAt }) => lastActivityAt !== null && localDay(new Date(lastActivityAt)) === day),
    };
  } catch {
    return null;
  }
}
