/**
 * Cores das páginas que o desktop mostra antes do app. `prefers-color-scheme` segue o último tema escolhido no Tino,
 * que a casca aplica antes de abrir a janela (`config/theme-preference.ts`). O claro usa as cores de `apps/web/src/ui/tokens.css`.
 */
export const pageColors = `:root{color-scheme:light dark;--bg:#0E0C0B;--text:#EDE7DF;--secondary:#CEC3B6;--accent:#D4895A;--on-accent:#0E0C0B}
@media (prefers-color-scheme:light){:root{--bg:#FDFDFD;--text:#171717;--secondary:#636363;--accent:#B2542B;--on-accent:#FFFFFF}}`;
