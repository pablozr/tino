# Tino design tokens

`apps/web/src/ui/tokens.css` is the source of truth. This file only explains it; if the two disagree, the CSS wins.

## Themes

Settings > Appearance offers Night (default), Day and Automatic (follows Windows). The choice lives in `localStorage` (`tino-theme`) and reaches the CSS as `data-theme` on `<html>`; the desktop app also recolors the Windows caption buttons. Day changes colors only: sizes, radii and fonts are shared. Windows high contrast replaces both themes with system colors.

Hueless grays and a single ember accent, in both themes. The sidebar and the page sit flush, split by a 1px border: no floating panels, no blur, no images behind the interface. Shadows are almost absent; only menus, notices and dialogs float (`--shadow-pop`).

| Token | Night | Day | Role |
| --- | --- | --- | --- |
| `--canvas`, `--bg`, `--surface` | `#0B0B0B` | `#FDFDFD` | Window and page |
| `--sidebar` | `#121212` | `#F7F7F7` | Sidebar |
| `--surface-2` | `#161616` | `#F5F5F5` | Blocks inside the page |
| `--well` | `#161616` | `#F1F1F1` | Sunken areas: board columns, segmented controls |
| `--card` | `#191919` | `#FFFFFF` | Cards, always with a 1px border |
| `--pop` | `#181818` | `#FFFFFF` | Menus, notices, dialogs |
| `--hover`, `--nav-active`, `--active` | white at 5, 7 and 9% | black, same idea | States, as layers over any background |
| `--border`, `--border-strong` | white at 9 and 15% | black, same idea | What separates areas |
| `--text` | `#F5F5F5` | `#171717` | Headings and primary text |
| `--text-body` | `#D4D4D4` | `#3A3A3A` | Body text |
| `--text-secondary` | `#A1A1A1` | `#636363` | Secondary text |
| `--accent` | `#E0925F` | `#B2542B` | Main action, current item |
| `--accent-text` | `#EAA97F` | `#9C4A24` | Accent-colored text |
| `--on-accent` | `#1B0F08` | `#FFFFFF` | Text and icons on an accent fill |
| `--ok` | `#8CC49D` | `#286B40` | Right, done |
| `--partial` | `#E2B56B` | `#8B5F0F` | Partly right, due for review |
| `--miss` | `#E58370` | `#B03F2C` | Wrong |

Each status color has a tint (`--ok-bg`, `--partial-bg`, `--miss-bg`). Status always comes with an icon or a word, never color alone.

## Typography

- Everything: Inter Variable (`--font-ui`), 14px base. Titles are 24 to 30px at weight 600; lesson text is 16px with 1.75 line height.
- Study covers only: Georgia (`--font-cover`), already on Windows, so they look like printed books.
- Code and data: no bundled mono font; the system stack `ui-monospace, "Cascadia Code", Consolas, monospace`.

## Radii

6px (`--radius-sm`), 8px (`--radius`), 10px (`--radius-lg`), 12px (`--radius-xl`), and pill (`999px`) for status badges.

## Covers

Every study gets a cloth-bound cover (`apps/web/src/covers`), drawn as SVG from the study's id and name: the same study always gets the same cover. Covers keep their own colors in both themes, like a real book. They are decorative, so screen readers skip them.

## Ribbon

The ribbon bookmark from the brand means "you pick up from here". It hangs from the large covers. Beside a lesson it becomes a thin line that grows as you read. Don't use it as plain decoration elsewhere.

## Brand mark "Retoma"

A closed book with a ribbon bookmark: you pick up where you left off. Chosen by Pablo in card 275 (option A); applied in card 278.

| Size | Source | Where |
| --- | --- | --- |
| 16 and 24 px | micro (`apps/web/src/ui/brand/tino-retoma-micro.svg`) | Sidebar and chat author (`BrandMark`), favicon (`apps/web/public/favicon.svg`), tray (`apps/desktop/assets/tray.png`, `tray@2x.png`) |
| 32 px and up | master drawing | `apps/desktop/assets/tino.ico` (16, 24, 32, 48 and 256 px): window, taskbar, NSIS installer and uninstaller |

- Colors are fixed in both themes: cover `#1C1916` to `#3A312A`, ribbon `#D4895A` to `#E0A47C`, pages `#EDE7DF`. The darker spine stop `#6B4430` exists only inside the mark. The SVG keeps fixed hex values (like the provider logos) because it must look the same outside the app, in the favicon and the `.ico`.
- In the sidebar the mark is 16 px, 8 px from the word "Tino" in Inter 600. It is decorative: `aria-hidden="true"` and `focusable="false"`, so screen readers read only the word.
- Don't recolor, outline, rotate or put the mark on the accent fill. Don't redraw it from icons: `BrandMark` copies the micro paths, and a test keeps them equal.
- `Tino.exe` and its Start menu and desktop shortcuts carry the mark too: the build edits the exe resources without signing it (`signExecutable: false`, ADR 0015).
