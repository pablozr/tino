import { lessonIdSchema } from "@tino/core/lesson/lesson.schema.ts";
import { savedIdSchema } from "@tino/core/saved/saved.schema.ts";
import { selectorEngineIdSchema } from "@tino/core/api/response.schema.ts";
import type { SelectorEngineId } from "@tino/core";
import { courseIdSchema } from "@tino/core/shared/id.schema.ts";

type Route =
  | { screen: "today" }
  | { screen: "board" }
  | { screen: "settings"; provider?: SelectorEngineId }
  | { screen: "lesson"; courseId: string; lessonId: string; from?: "today" }
  // Sem aula, é a revisão misturada de todas as aulas do dia.
  | { screen: "review"; courseId?: string; lessonId?: string }
  | { screen: "study"; courseId: string; lesson?: string }
  | { screen: "trail"; courseId: string }
  | { screen: "tutor"; ask?: string; draft?: string; saved?: string };

export function parseRoute(hash: string): Route {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const params = new URLSearchParams(query);
  const [screen, courseId, lessonId] = path.split("/");
  if (screen === "aula" && courseId && lessonId) {
    return { screen: "lesson", courseId, lessonId, ...(params.get("from") === "today" ? { from: "today" as const } : {}) };
  }
  if (screen === "revisao" && courseId && lessonId) return { screen: "review", courseId, lessonId };
  if (screen === "revisao" && !courseId) return { screen: "review" };
  if (screen === "estudo") {
    const study = courseIdSchema.safeParse(courseId);
    if (study.success) {
      const lesson = lessonIdSchema.safeParse(params.get("lesson"));
      return { screen: "study", courseId: study.data, ...(lesson.success ? { lesson: lesson.data } : {}) };
    }
  }
  if (screen === "trilha") {
    const trail = courseIdSchema.safeParse(courseId);
    if (trail.success) return { screen: "trail", courseId: trail.data };
  }
  if (screen === "orientador") {
    const ask = params.get("ask");
    const draft = params.get("draft");
    const saved = savedIdSchema.safeParse(params.get("saved"));
    return {
      screen: "tutor",
      ...(ask ? { ask } : {}),
      ...(draft ? { draft } : {}),
      ...(saved.success ? { saved: saved.data } : {}),
    };
  }
  if (screen === "quadro") return { screen: "board" };
  if (screen === "configuracoes") {
    // Provedor que a tela destaca ao abrir (card 235): o foco vai para o cartão dele.
    const provider = selectorEngineIdSchema.safeParse(params.get("provedor"));
    return { screen: "settings", ...(provider.success ? { provider: provider.data } : {}) };
  }
  if (screen === "hoje") return { screen: "today" };
  return { screen: "tutor" };
}

export function routeHref(route: Route): string {
  switch (route.screen) {
    case "today":
      return "#/hoje";
    case "board":
      return "#/quadro";
    case "settings":
      return `#/configuracoes${route.provider ? `?provedor=${route.provider}` : ""}`;
    case "lesson":
      return `#/aula/${route.courseId}/${route.lessonId}${route.from ? `?from=${route.from}` : ""}`;
    case "review":
      return route.courseId ? `#/revisao/${route.courseId}/${route.lessonId}` : "#/revisao";
    case "study":
      return `#/estudo/${route.courseId}${route.lesson ? `?lesson=${route.lesson}` : ""}`;
    case "trail":
      return `#/trilha/${route.courseId}`;
    case "tutor": {
      const params = new URLSearchParams();
      if (route.ask) params.set("ask", route.ask);
      if (route.draft) params.set("draft", route.draft);
      if (route.saved) params.set("saved", route.saved);
      const query = params.toString();
      return `#/orientador${query ? `?${query}` : ""}`;
    }
  }
}
