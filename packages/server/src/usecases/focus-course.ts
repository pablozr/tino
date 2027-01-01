import { planFrontmatterSchema } from "@tino/core";
import type { Plan, Result, VaultPort } from "@tino/core";

/**
 * Põe o curso em foco no plano, sem mexer em minutos, semanas e texto; sem plano, cria um. `readPlan` dá `null` tanto sem
 * arquivo quanto com ele ilegível, e no segundo caso gravar apagaria o texto do aluno: por isso a recusa. Chamar de dentro da fila.
 */
export async function focusCourse(vault: VaultPort, courseId: string): Promise<Result<Plan>> {
  const current = await vault.readPlan();
  const issue = current === null ? vault.issues().find(({ path }) => path === "plano.md") : undefined;
  if (issue) return { ok: false, error: issue };
  const plan: Plan = { ...(current ?? { ...planFrontmatterSchema.parse({}), body: "" }), currentCourse: courseId };
  await vault.writePlan(plan);
  return { ok: true, value: plan };
}

/**
 * Cofre em que o primeiro curso criado vira o foco sozinho, venha ele da conversa, do Codex ou do MCP. Quem cria curso já
 * está dentro da fila. Falhar em pôr o foco não desfaz o curso, que o aluno ainda pode escolher.
 */
export function focusFirstCourse(vault: VaultPort, log: (message: string) => void): VaultPort {
  return {
    ...vault,
    async writeCourse(course) {
      const before = await vault.listCourses();
      await vault.writeCourse(course);
      // Curso ilegível também conta: a pasta não está vazia.
      if (before.courses.length > 0 || before.issues.length > 0) return;
      try {
        const focused = await focusCourse(vault, course.id);
        if (!focused.ok) log(`primeiro curso sem foco: plano.md inválido (${focused.error.message})`);
      } catch (err) {
        log(`primeiro curso sem foco: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  };
}
