/** Subconjunto estrutural de AbortSignal: o core não tem DOM nem Node, e o AbortSignal real é atribuível a este tipo. */
export type AbortSignalLike = {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: "abort", listener: () => void): void;
};
