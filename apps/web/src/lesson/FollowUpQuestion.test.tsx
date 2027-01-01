import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FollowUpQuestion } from "./FollowUpQuestion.tsx";

const noop = () => {};

describe("FollowUpQuestion", () => {
  it("dá ao campo de resposta o nome da pergunta", () => {
    const html = renderToStaticMarkup(<FollowUpQuestion draftKey="x" question="Por que a fila?" pending={false} onSend={noop} onSkip={noop} />);
    const questionId = html.match(/<p id="([^"]+)"[^>]*>“Por que a fila\?”<\/p>/)?.[1];
    expect(questionId).toBeTruthy();
    expect(html).toContain(`<textarea aria-labelledby="${questionId}"`);
  });
});
