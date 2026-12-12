# Tino design tokens

`apps/web/src/ui/tokens.css` is the source of truth. This file only explains it; if the two disagree, the CSS wins.

## Palette "Charred cedar"

A warm near-black with a single ember accent. Core ramp: `#0A0908`, `#12100E`, `#1C1916`, `#2A2420`, `#4A3F36`.

| Token | Value | Role |
| --- | --- | --- |
| `--canvas` | `#0A0908` | Window background behind the panels |
| `--bg` | `#0E0C0B` | App background, text on filled status icons |
| `--sidebar` | `#100E0D` | Sidebar |
| `--surface` | `#12100E` | Panels and cards |
| `--surface-2` | `#171412` | Raised elements (composer, code blocks) |
| `--hover` | `#171412` | Hover state |
| `--active` | `#1C1916` | Pressed or selected state |
| `--border` | `#1F1B18` | Default borders |
| `--border-strong` | `#2A2420` | Emphasized borders, scrollbar thumb |
| `--card-hover-border` | `#3A312A` | Card border on hover |
| `--text` | `#EDE7DF` | Headings and primary text |
| `--text-body` | `#C9C0B4` | Body text |
| `--text-secondary` | `#9A8E81` | Secondary text |
| `--icon-tertiary` | `#85796D` | Quiet icons |
| `--accent-text` | `#E0A47C` | Accent-colored text |
| `--accent-bg` | `rgba(212, 137, 90, 0.13)` | Accent tint |
| `--progress-mid` | `#3A312A` | In-progress segment |
| `--segment-active` | `#1F1B18` | Active segmented control |

## Accent ember

`--accent` is `#D4895A`. It is a light color, so light text on it fails contrast. Anything drawn on an accent fill (button label, icon) uses `--on-accent` (`#0A0908`). Bars and dots without text need no foreground.

## Status colors

| Status | Color | Tint |
| --- | --- | --- |
| `--ok` | `#7DB88F` | `--ok-bg` |
| `--partial` | `#D9A85B` | `--partial-bg` |
| `--miss` | `#D7705F` | `--miss-bg` |

## Typography

- UI: Inter Variable (`@fontsource-variable/inter`), 13px base.
- Code and data: no bundled mono font; the system stack `ui-monospace, "Cascadia Code", Consolas, monospace`.
- Code blocks in lessons: 12.5px everywhere (explanation, Example, exercise context, correction, check answer). The chat keeps its own size.

## Radii

4px (`--radius-sm`), 6px (`--radius`), 8px (`--radius-lg`), 10px (`--radius-xl`), 14px (`--radius-panel`), and pill (`999px`).

## Texture rules

"Smolder grain" is an ember radial glow from the bottom-left plus film grain at low opacity (about 8%, overlay blend), defined on `body` and `body::before` in `global.css`.

- Only on the window background and empty states.
- Never behind body text, code or tables: panels stay opaque.
- Never animated.

## Brand mark "Retoma"

A closed book with a ribbon bookmark: you pick up where you left off. Chosen by Pablo in card 275 (option A); applied in card 278.

| Size | Source | Where |
| --- | --- | --- |
| 16 and 24 px | micro (`apps/web/src/ui/brand/tino-retoma-micro.svg`) | Sidebar and chat author (`BrandMark`), favicon (`apps/web/public/favicon.svg`), tray (`apps/desktop/assets/tray.png`, `tray@2x.png`) |
| 32 px and up | master drawing | `apps/desktop/assets/tino.ico` (16, 24, 32, 48 and 256 px): window, taskbar, NSIS installer and uninstaller |

- Colors come from the palette: cover `#1C1916` to `#3A312A`, ribbon `--accent` `#D4895A` to `--accent-text` `#E0A47C`, pages `--text` `#EDE7DF`. The darker spine stop `#6B4430` exists only inside the mark. The SVG keeps fixed hex values (like the provider logos) because it must look the same outside the app, in the favicon and the `.ico`.
- In the sidebar the mark is 16 px, 8 px from the word "Tino" in Inter 600. It is decorative: `aria-hidden="true"` and `focusable="false"`, so screen readers read only the word.
- Don't recolor, outline, rotate or put the mark on the accent fill. Don't redraw it from icons: `BrandMark` copies the micro paths, and a test keeps them equal.
- `Tino.exe` and its Start menu and desktop shortcuts carry the mark too: the build edits the exe resources without signing it (`signExecutable: false`, ADR 0015).
