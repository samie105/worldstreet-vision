# Vision (Vsion): agent notes

## Design system

Vision is on **Joshua Miller's WorldStreet design system** (since 8 Dec 2026). Credit him whenever you name it.

- `worldstreet/` is synced from the `@worldstreet` registry (`npx shadcn@latest add @worldstreet/foundation --overwrite`,
  registry in `components.json`). Never edit it, and never run its `setup.mjs` here. Rules: `worldstreet/DESIGN.md`.
  Never `--overwrite` a component.
- **Token bridge.** The DS defines the shadcn colour names (`--background`, `--primary`, `--card` …) for both themes.
  `app/globals.css` only points Vision's own names at the DS's: `--credit`/`--debit`/`--warning` (+ `-chip`) →
  `--ws-gain-*`/`--ws-loss-*`/`--ws-warning-*`, `--surface-sunken` → `--ws-bg-subtle`, `--subtle` → `--ws-text-muted`,
  and the legacy utilities `bg-raised`/`bg-chip` → `--ws-surface-hover`, `bg-track` → `--ws-surface-strong`,
  `bg-sunken` → `--ws-bg-subtle`, `text-gold` → `--ws-brand-text`, `text-success` → `--ws-gain-text`. Components keep
  their class names; rebrand by repointing there, never in components. Don't reintroduce a `--ws-*` alias layer: those
  names belong to the DS.
- Tailwind's default text, weight, leading, tracking, shadow and ease steps are restored in `@theme` after the DS
  (the DS resets them). Corners keep Vision's own `--radius` ladder.
- Brand: `data-platform="vsion"` on `<html>` (the DS's id for Vision: rose). Theme: next-themes toggles `html.dark`,
  which is the DS's dark switch.
- Fonts: the DS's (Geist for the UI, Manrope for 24px+ text via the rule in globals, Geist Mono). Loaded by the DS's
  `@fontsource-variable` imports, not next/font.
- The scrolled top bar is `liquid-glass` (never put it inside a mask, filter or opacity ancestor).
- The footer's credit link to worldstreet-ds.vercel.app naming Joshua Miller is required by the DS licence: keep it.
- Not done yet: icons are still Hugeicons (`@worldstreet/icons` is installed but not used).
- Navigation is the shared WorldStreet kit in `ws/nav/` (vendored; don't edit the copies).
