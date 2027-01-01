import type { BoardCard as Card } from "@tino/core";
import { routeHref } from "../app/routes.ts";
import { contentLang } from "../language/content-language.ts";
import { useLanguage } from "../language/language.ts";
import { neighbourAfterRemoval } from "../layout/studies.ts";
import { Icon } from "../ui/Icon.tsx";
import { savedHint } from "./format.ts";
import { boardMessages } from "./messages.ts";
import styles from "./SavedCard.module.css";
import { useDiscardSaved } from "./useSaved.ts";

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

/** Uma linha do que foi guardado: abre a conversa para decidir, ou descarta. */
export function SavedCard({ card, inbox = false }: { card: Card; inbox?: boolean }) {
  const discard = useDiscardSaved();
  const language = useLanguage();
  if (!card.saved) return null;
  const { id, kind } = card.saved;
  return (
    <div className={styles.card}>
      <a href={routeHref({ screen: "tutor", ask: "guardado", saved: id })} data-saved-card={id} className={styles.link}>
        <span className={styles.heading}>
          <Icon name={kind === "link" ? "link" : "note"} />
          <span className={styles.title} lang={contentLang(card.title)}>{card.title}</span>
        </span>
        <span className={styles.hint}>{savedHint(card, new Date(), inbox, language)}</span>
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
