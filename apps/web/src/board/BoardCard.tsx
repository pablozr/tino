import type { BoardCard as Card } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { neighbourAfterRemoval } from "../layout/studies.ts";
import { Icon } from "../ui/Icon.tsx";
import styles from "./BoardCard.module.css";
import { cardHint, savedHint } from "./format.ts";
import { boardMessages } from "./messages.ts";
import { useDiscardSaved } from "./useSaved.ts";

type Column = "saved" | "todo" | "week" | "done";

const tagIcon = { planned: "circleDashed", saved: "note", todo: "lesson", week: "play", done: "check", review: "recall" } as const;

/** O cartão descartado some: o foco vai para o guardado seguinte, o anterior se era o último, ou o título da tela. */
function moveFocusFrom(id: string) {
  const links = [...document.querySelectorAll<HTMLElement>("[data-saved-card]")];
  const target = neighbourAfterRemoval(
    links.map((link) => link.dataset.savedCard ?? ""),
    id,
  );
  const link = links.find((item) => item.dataset.savedCard === target);
  (link ?? document.querySelector<HTMLElement>("main h1"))?.focus();
}

function SavedCard({ card, inbox }: { card: Card; inbox: boolean }) {
  const discard = useDiscardSaved();
  const language = useLanguage();
  if (!card.saved) return null;
  const { id, kind } = card.saved;
  return (
    <div className={`${styles.card} ${styles.savedCard}`}>
      <a href={routeHref({ screen: "tutor", ask: "guardado", saved: id })} data-saved-card={id} className={styles.savedLink}>
        <span className={styles.savedTitle}>
          <Icon name={kind === "link" ? "link" : "note"} />
          <span className={styles.title} lang={contentLang(card.title)}>{card.title}</span>
        </span>
        <span className={`${styles.hint} ${styles.savedHint}`}>{savedHint(card, new Date(), inbox, language)}</span>
      </a>
      <button
        type="button"
        aria-label={boardMessages[language].discard}
        className={styles.discard}
        disabled={discard.isPending}
        onClick={() => {
          moveFocusFrom(id);
          discard.mutate(id);
        }}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

export function BoardCard({ card, column, courseTitle, inbox = false }: { card: Card; column: Column; courseTitle: string; inbox?: boolean }) {
  const language = useLanguage();
  if (card.kind === "saved") return <SavedCard card={card} inbox={inbox} />;
  const href = card.lessonRef
    ? routeHref({ screen: "lesson", ...card.lessonRef })
    : routeHref({ screen: "tutor", draft: boardMessages[language].draft(card.title, courseTitle) });
  const hint = cardHint(card, column, language);
  const state = card.kind === "planned" ? "planned" : column === "done" && card.result?.backToReview ? "review" : column;
  return (
    <a href={href} className={styles.card}>
      <span className={styles.title} lang={contentLang(card.title, courseTitle)}>{card.title}</span>
      {hint ? <span className={styles.tag} data-state={state}><Icon name={tagIcon[state]} />{hint}</span> : null}
    </a>
  );
}
