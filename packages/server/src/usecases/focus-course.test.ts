import type { Course, VaultPort } from "@tino/core";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTempVaults } from "../testing/temp-vault.ts";
import { focusFirstCourse } from "./focus-course.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

const course = (id: string): Course => ({ id, title: id, goal: "meta", description: "", createdAt: "2026-11-30", outline: [{ id: "01-a", title: "A" }] });

async function empty(): Promise<{ vault: VaultPort; root: string; log: ReturnType<typeof vi.fn<(message: string) => void>> }> {
  const { vault, root } = await vaults.make();
  await rm(join(root, "cursos"), { recursive: true });
  await rm(join(root, "plano.md"));
  const log = vi.fn<(message: string) => void>();
  return { vault: focusFirstCourse(vault, log), root, log };
}

describe("focusFirstCourse", () => {
  it("o primeiro curso vira o foco e o segundo não troca", async () => {
    const { vault } = await empty();
    await vault.writeCourse(course("rust"));
    expect(await vault.readPlan()).toEqual({ currentCourse: "rust", dailyMinutes: 25, body: "" });
    await vault.writeCourse(course("go"));
    expect((await vault.readPlan())?.currentCourse).toBe("rust");
  });

  it("mantém minutos, semanas e texto do plano feito antes do curso", async () => {
    const { vault } = await empty();
    const plan = { dailyMinutes: 40, startedOn: "2026-11-01", weeks: 6, body: "Semana 1: base." };
    await vault.writePlan(plan);
    await vault.writeCourse(course("rust"));
    expect(await vault.readPlan()).toEqual({ ...plan, currentCourse: "rust" });
  });

  it("com cursos e sem foco, criar outro ou atualizar um não escolhe por conta própria", async () => {
    const { vault } = await vaults.make();
    await vault.writePlan({ dailyMinutes: 25, body: "" });
    const focused = focusFirstCourse(vault, () => {});
    await focused.writeCourse(course("rust"));
    await focused.writeCourse({ ...course("rust"), title: "Rust" });
    expect((await vault.readPlan())?.currentCourse).toBeUndefined();
  });

  it("plano inválido fica como está e o curso é criado", async () => {
    const { vault, root, log } = await empty();
    const broken = "---\ndailyMinutes: 5\n---\n\nMeu texto.\n";
    await writeFile(join(root, "plano.md"), broken);
    await vault.writeCourse(course("rust"));
    expect((await vault.readCourse("rust")).ok).toBe(true);
    expect(await readFile(join(root, "plano.md"), "utf8")).toBe(broken);
    expect(log).toHaveBeenCalledOnce();
  });
});
