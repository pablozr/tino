# Tino design tokens

`apps/web/src/ui/tokens.css` is the source of truth. This file only explains it; if the two disagree, the CSS wins.

## Themes

Settings > Appearance offers Night (default), Day and Automatic (follows Windows). The choice lives in `localStorage` (`tino-theme`) and reaches the CSS as `data-theme` on `<html>`; the desktop app also recolors the Windows caption buttons. Day changes colors only: sizes, radii and fonts are shared. Windows high contrast replaces both themes with system colors.

A warm near-black by night, a warm paper gray by day, with one ember accent in both. The window background holds the sidebar; the page sits on a single raised panel.

| Token | Night | Day | Role |
| --- | --- | --- | --- |
| `--canvas`, `--bg`, `--sidebar` | `#0D0B0A` | `#E6E4E1` | Window background and sidebar |
| `--surface` | `#1A1715` | `#FBFAF9` | The page panel |
| `--surface-2`, `--hover` | `#24201D` | `#F1EFEC` | Raised elements and hover |
| `--well` | `#13100F` | `#EFEDE9` | Sunken areas: board columns, segmented controls |
| `--card` | `#24201D` | `#FFFFFF` | Cards that sit on a well |
| `--active` | `#2F2A26` | `#E6E3DF` | Pressed or selected state |
| `--text` | `#F4EEE6` | `#1D1714` | Headings and primary text |
| `--text-body` | `#D6CCC0` | `#3F3732` | Body text |
| `--text-secondary` | `#A99D90` | `#62584F` | Secondary text |
| `--accent` | `#E0925F` | `#B2542B` | Main action, current item, ribbon |
| `--accent-text` | `#EAA97F` | `#9C4A24` | Accent-colored text |
| `--on-accent` | `#1B0F08` | `#FFFFFF` | Text and icons on an accent fill |
| `--ok` | `#8CC49D` | `#286B40` | Right, done |
| `--partial` | `#E2B56B` | `#8B5F0F` | Partly right, due for review |
| `--miss` | `#E58370` | `#B03F2C` | Wrong |

Each status color has a tint (`--ok-bg`, `--partial-bg`, `--miss-bg`). Status always comes with an icon or a word, never color alone.

## Typography

- Reading and titles: Literata Variable (`--font-read`), a serif made for long reading. Page titles, lesson text, the "Tino" wordmark.
- Interface: Inter Variable (`--font-ui`), 14px base.
- Code and data: no bundled mono font; the system stack `ui-monospace, "Cascadia Code", Consolas, monospace`.

## Radii

6px (`--radius-sm`), 9px (`--radius`), 12px (`--radius-lg`), 14px (`--radius-xl`), 16px (`--radius-panel`), and pill (`999px`).

## Covers

Every study gets a cloth-bound cover (`apps/web/src/covers`), drawn as SVG from the study's id and name: the same study always gets the same cover. Covers keep their own colors in both themes, like a real book. They are decorative, so screen readers skip them.

## Ribbon

The ribbon bookmark from the brand means "you pick up from here". It hangs at the top of Today, over the large covers, and beside a lesson, where it grows as you read. Don't use it as plain decoration elsewhere.

## Brand mark "Retoma"

A closed book with a ribbon bookmark: you pick up where you left off. Chosen by Pablo in card 275 (option A); applied in card 278.

| Size | Source | Where |
| --- | --- | --- |
| 16 and 24 px | micro (`apps/web/src/ui/brand/tino-retoma-micro.svg`) | Sidebar and chat author (`BrandMark`), favicon (`apps/web/public/favicon.svg`), tray (`apps/desktop/assets/tray.png`, `tray@2x.png`) |
| 32 px and up | master drawing | `apps/desktop/assets/tino.ico` (16, 24, 32, 48 and 256 px): window, taskbar, NSIS installer and uninstaller |

- Colors are fixed in both themes: cover `#1C1916` to `#3A312A`, ribbon `#D4895A` to `#E0A47C`, pages `#EDE7DF`. The darker spine stop `#6B4430` exists only inside the mark. The SVG keeps fixed hex values (like the provider logos) because it must look the same outside the app, in the favicon and the `.ico`.
- In the sidebar the mark is 16 px, 8 px from the word "Tino" in Literata 500. It is decorative: `aria-hidden="true"` and `focusable="false"`, so screen readers read only the word.
- Don't recolor, outline, rotate or put the mark on the accent fill. Don't redraw it from icons: `BrandMark` copies the micro paths, and a test keeps them equal.
- `Tino.exe` and its Start menu and desktop shortcuts carry the mark too: the build edits the exe resources without signing it (`signExecutable: false`, ADR 0015).
