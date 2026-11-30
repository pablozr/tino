import { markLessonDone, setItemStatus } from "@tino/core";
import type { LessonRef, VaultPort } from "@tino/core";

/** Grava o progresso primeiro; só depois marca a aula como feita na sessão do dia. */
export async function completeLesson(deps: { vault: VaultPort; now: () => Date }, ref: LessonRef): Promise<void> {
  const { vault } = deps;
  await vault.writeProgress(markLessonDone(await vault.readProgress(), ref, deps.now().toISOString()));

  let session = await vault.readToday();
  if (!session) return;
  const matching = session.items.filter((i) => i.kind === "lesson" && i.status === "pending" && i.lessonRef.courseId === ref.courseId && i.lessonRef.lessonId === ref.lessonId);
  if (matching.length === 0) return;
  for (const item of matching) {
    const next = setItemStatus(session, item.id, "done");
    if (next.ok) session = next.value;
  }
  await vault.writeToday(session);
}
