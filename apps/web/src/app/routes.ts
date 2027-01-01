import { lessonIdSchema } from "@tino/core/lesson/lesson.schema.ts";
import { savedIdSchema } from "@tino/core/saved/saved.schema.ts";
import { selectorEngineIdSchema } from "@tino/core/api/response.schema.ts";
import type { ReviewCardRef, SelectorEngineId } from "@tino/core";
import { courseIdSchema } from "@tino/core/shared/id.schema.ts";

type Route =
  | { screen: "today" }
  // `week`: abre a semana para editar.
  | { screen: "direction"; week?: boolean }
  | { screen: "settings"; provider?: SelectorEngineId }
  | { screen: "lesson"; courseId: string; lessonId: string; from?: "today" }
  // Sem aula, é a revisão misturada de todas as aulas do dia ou só dos `cards`; com eles no endereço, recarregar não puxa outros.
  | { screen: "review"; courseId?: string; lessonId?: string; cards?: ReviewCardRef[] }
  | { screen: "study"; courseId: string; lesson?: string }
  | { screen: "tutor"; ask?: string; draft?: string; saved?: string };

/** "curso/aula/cartão"; o id do cartão é o resto, mesmo que tenha barra. */
function parseCard(value: string): ReviewCardRef[] {
  const [courseId, lessonId, ...rest] = value.split("/");
  const cardId = rest.join("/");
  return courseId && lessonId && cardId ? [{ lessonRef: { courseId, lessonId }, cardId }] : [];
}

export function parseRoute(hash: string): Route {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const params = new URLSearchParams(query);
  const [screen, courseId, lessonId] = path.split("/");
  if (screen === "aula" && courseId && lessonId) {
    return { screen: "lesson", courseId, lessonId, ...(params.get("from") === "today" ? { from: "today" as const } : {}) };
  }
  if (screen === "revisao" && courseId && lessonId) return { screen: "review", courseId, lessonId };
  if (screen === "revisao" && !courseId) {
    const cards = params.getAll("cartao").flatMap(parseCard);
    return { screen: "review", ...(cards.length > 0 ? { cards } : {}) };
  }
  if (screen === "estudo") {
    const study = courseIdSchema.safeParse(courseId);
    if (study.success) {
      const lesson = lessonIdSchema.safeParse(params.get("lesson"));
      return { screen: "study", courseId: study.data, ...(lesson.success ? { lesson: lesson.data } : {}) };
    }
  }
  if (screen === "trilha") {
    // Link antigo: a trilha virou o centro do Estudo.
    const study = courseIdSchema.safeParse(courseId);
    if (study.success) return { screen: "study", courseId: study.data };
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
  // `quadro` e `guardados` são links antigos: o que ficava neles mora em Rumo.
  if (screen === "rumo" || screen === "quadro" || screen === "guardados") return { screen: "direction", ...(params.has("semana") ? { week: true } : {}) };
  if (screen === "configuracoes") {
    // Provedor que a tela destaca ao abrir (card 235): o foco vai para o cartão dele.
    const provider = selectorEngineIdSchema.safeParse(params.get("provedor"));
    return { screen: "settings", ...(provider.success ? { provider: provider.data } : {}) };
  }
  // `#/hoje`, o endereço vazio e o que não existe abrem Agora.
  return { screen: "today" };
}

export function routeHref(route: Route): string {
  switch (route.screen) {
    case "today":
      return "#/hoje";
    case "direction":
      return route.week ? "#/rumo?semana" : "#/rumo";
    case "settings":
      return `#/configuracoes${route.provider ? `?provedor=${route.provider}` : ""}`;
    case "lesson":
      return `#/aula/${route.courseId}/${route.lessonId}${route.from ? `?from=${route.from}` : ""}`;
    case "review": {
      if (route.courseId) return `#/revisao/${route.courseId}/${route.lessonId}`;
      const params = new URLSearchParams(route.cards?.map(({ lessonRef, cardId }) => ["cartao", `${lessonRef.courseId}/${lessonRef.lessonId}/${cardId}`]));
      return params.size > 0 ? `#/revisao?${params}` : "#/revisao";
    }
    case "study":
      return `#/estudo/${route.courseId}${route.lesson ? `?lesson=${route.lesson}` : ""}`;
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
