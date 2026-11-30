# Design: Productivity Theme Collection

All seven productivity themes omit `effects.backgroundAnimation` (except Blueprint's optional preview-only drafting lines, disabled by default) so `ThemeBackdrop` mounts zero RAF loops and zero WebGL contexts.
- **E-Ink** (`e-ink`, `e-ink-sepia`): `#F5F3ED` / `#EAE2D0` paper, `#333333` ink, zero shadows, monochrome chart palette (`--theme-chart-monochrome: 1`).
- **Manuscript** (`manuscript`, `manuscript-light`): `#F1E3C4`, `#D5C09B`, `#8F7453`, `#403123`, serif reading typography, subtle paper grain.
- **OLED Midnight** (`oled-midnight`): `#000000` background, `#151515` elevated surface, `#A0AFFF` restrained accent.
- **Nordic** (`nordic`, `nordic-light`): `#2E3440`, `#4C566A`, `#88C0D0`, `#ECEFF4` (plus light frost variant).
- **Blueprint** (`blueprint`): `#102B4E`, `#1B4675`, `#6399C6`, `#DCEEFF`, subtle CSS engineering grid (`--theme-surface-texture: grid`).
- **Rosé Pine** (`rose-pine`, `rose-pine-dawn`): `#191724`, `#524F67`, `#EBBCBA`, `#9CCFD8` (MIT attribution in `docs/THEME_LICENSES.md`).
- **Solarized** (`solarized-dark`, `solarized-light`): `#002B36` / `#FDF6E3`, `#586E75`, `#B58900` (MIT attribution in `docs/THEME_LICENSES.md`).
