import { localizeAgentError } from "@tino/agent";
import { directionCourseId, directionStrength } from "@tino/core";
import type { DirectionBrief, DirectionOption, LanguagePreference, TutorPort, VaultPort } from "@tino/core";
import { HttpError } from "../http/http-error.ts";
import { currentLanguage, serverMessages } from "../messages.ts";
import { focusCourse } from "./focus-course.ts";

/** O pedido ao autor: um curso do tamanho do teste, e não uma formação inteira. */
function courseBrief({ title, whyNow, have, missing, experiment }: DirectionOption, { weeklyMinutes }: DirectionBrief): string {
  return [
    `Teste prático de ${experiment.days} dias para decidir se vale seguir em: ${title}.`,
    `Por que agora: ${whyNow}`,
    `Pergunta que o teste responde: ${experiment.question}`,
    `Tarefa do teste: ${experiment.task}`,
    `Entrega final: ${experiment.deliverable}`,
    `Sinal de que deu certo: ${experiment.goodSign}`,
    `A pessoa já tem: ${have.join("; ") || "não informado"}`,
    `Falta para o teste: ${missing.join("; ") || "não informado"}`,
    `Planeje exatamente ${experiment.sessions} aulas curtas, que caibam em ${weeklyMinutes} minutos por semana. Cada uma avança a tarefa, e a última fecha a entrega.`,
    "A prática é investigar, ler, revisar, decidir, especificar para um agente ou conversar com alguém da área. Não peça que a pessoa escreva código.",
  ].join("\n");
}

/**
 * Registra a escolha, cria o curso do teste e põe em foco. Cada passo confere o que já existe, então repetir o pedido
 * retoma de onde parou; o id do curso sai da direção e da data, e por isso não duplica. Devolve o id do curso.
 */
export async function chooseDirection(
  deps: { vault: VaultPort; tutor: TutorPort; now: () => Date; serialize: <T>(task: () => Promise<T>) => Promise<T>; language?: LanguagePreference },
  { name, directionId }: { name: string; directionId: string },
  signal: AbortSignal,
): Promise<string> {
  const { vault, tutor, now, serialize } = deps;
  const language = await currentLanguage(deps.language);
  const t = serverMessages[language];
  const record = (await vault.listDirections()).find((item) => item.name === name);
  const direction = record?.directions.find(({ id }) => id === directionId);
  if (!record || !direction) throw new HttpError(404, "not_found", t.directionNotFound);
  if (directionStrength(direction, record.date) === "watch") throw new HttpError(409, "conflict", t.directionWatchOnly);

  const courseId = directionCourseId(record, directionId);
  const checkBlocked = async () => {
    const [plan, studies, { issues }] = await Promise.all([vault.readPlan(), vault.readStudies(), vault.listCourses(courseId)]);
    if (plan === null && vault.issues().some(({ path }) => path === "plano.md")) throw new HttpError(409, "conflict", t.planUnreadable);
    if (studies.archived.includes(courseId)) throw new HttpError(409, "conflict", t.courseArchived);
    if (issues.some(({ path }) => path === `cursos/${courseId}/COURSE.md`)) throw new HttpError(409, "conflict", t.courseUnreadable);
  };
  await checkBlocked();

  if (record.chosen?.directionId !== directionId) {
    const saved = await serialize(() => vault.chooseDirection(name, { directionId, at: now().toISOString(), courseId }));
    if (!saved) throw new HttpError(409, "conflict", t.directionChanged);
  }
  if (!(await vault.readCourse(courseId)).ok) {
    const created = await tutor.createCourse({ courseId, brief: courseBrief(direction, record.brief), signal });
    if (!created.ok) throw new HttpError(502, "upstream_failed", localizeAgentError(created.error.message, language));
  }
  await serialize(async () => {
    if (signal.aborted) return;
    await checkBlocked();
    const focused = await focusCourse(vault, courseId);
    if (!focused.ok) throw new HttpError(409, "conflict", t.planUnreadable);
  });
  return courseId;
}
