import { currentDirection } from "@tino/core";
import type { buildTutorContext, VaultPort } from "@tino/core";

/** Um perfil que existe e não abre ainda é de alguém conhecido: a entrevista não recomeça por cima dele. */
export async function profileExists(vault: VaultPort): Promise<boolean> {
  return (await vault.readProfile()) !== null || vault.issues().some(({ path }) => path === "perfil.md");
}

/** De onde a conversa geral parte: a direção vigente e o curso em foco, se não foi arquivado. */
export async function generalFocus(vault: VaultPort, today: string): Promise<Pick<Parameters<typeof buildTutorContext>[0], "direction" | "current">> {
  const [records, plan, studies, progress] = await Promise.all([vault.listDirections(), vault.readPlan(), vault.readStudies(), vault.readProgress()]);
  const record = currentDirection(records);
  const focused = plan?.currentCourse && !studies.archived.includes(plan.currentCourse) ? plan.currentCourse : null;
  const course = focused ? (await vault.listCourses(focused)).courses[0] : undefined;
  return { ...(record ? { direction: { record, today } } : {}), ...(course ? { current: { course, progress } } : {}) };
}
