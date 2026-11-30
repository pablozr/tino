import type { ReviewState } from "./review.types.ts";

export function emptyReviewState(): ReviewState {
  return { version: 1, cards: {} };
}
