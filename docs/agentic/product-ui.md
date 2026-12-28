# Product/UI Context

Read this for UI, UX, layout, theme, and page workflow tasks.

## Product Direction

- Quiet, minimal, data-first running dashboard.
- Keep map, static route gallery, activity ledger, statistics, sync, and data-source workflows.
- Avoid old cyber/neon direction for active product surfaces.
- UI should feel like an operational workspace, not a marketing page.

## Active Shell

- Root layout: `apps/web/src/app/layout.tsx`
- Providers: `apps/web/src/app/providers.tsx`
- Active app shell: `apps/web/src/components/AppLayout.tsx`
- Global styles/tokens: `apps/web/src/app/globals.css`

`AppLayout` owns:
- grouped desktop navigation
- sticky contextual header
- native modal mobile drawer
- theme toggle
- language toggle
- contextual quick actions

## Localization

- Current UI languages: English, Simplified Chinese, and Japanese.
- Translation state lives in `apps/web/src/lib/i18n.tsx`.
- `I18nProvider` is wired through `apps/web/src/app/providers.tsx`; use `useI18n()` for visible app copy.
- The language toggle is an icon button in `apps/web/src/components/AppLayout.tsx` and cycles `en -> zh -> ja`.
- Locale defaults to the browser language on first visit. Manual language changes are saved as an explicit preference in localStorage and then override browser language on later visits.
- Keep route names, dashboard slogans, empty states, button labels, and map/sync helper copy in the shared dictionaries instead of hard-coding new visible strings.
- Current hero slogan:
  - English: "Leave a running trace in every city you reach."
  - Chinese: "在每座抵达的城市，留下跑步轨迹。"
  - Japanese: "訪れたすべての街に、走った軌跡を残す。"

## Theme Rules

- Theme provider uses `next-themes` with class strategy.
- Use `resolvedTheme` for toggles, not raw `theme`, because `theme` can be `system`.
- Typography uses self-hosted Fontsource variable fonts: Manrope for Latin/numerics, JetBrains Mono for monospace, Noto Sans SC for Simplified Chinese, and Noto Sans JP for Japanese. Keep CJK fonts neutral and data-friendly; avoid decorative handwritten or rounded display fonts for operational UI.
- Light/dark core tokens live in `globals.css`:
  - `--bg-0`, `--bg-1`, `--bg-2`
  - `--surface`, `--surface-2`
  - `--sidebar-bg`, `--header-bg`
  - `--border`
  - `--text-strong`, `--text-muted`
- Prefer `text-[var(--text-strong)]` and `text-[var(--text-muted)]` for app-shell pages.

## Shared UI Utilities

- `.panel`
- `.panel-header`
- `.panel-body`
- `.metric-label`
- `.metric-value`
- `.action-primary`
- `.action-secondary`
- `.action-ghost`
- `.section-title`
- `.section-subtitle`

Use these before adding new one-off card/button styles.

## Active Pages

- `/dashboard`: `apps/web/src/app/dashboard/page.tsx`, implementation in `dashboard/CyberDashboard.tsx` despite the legacy filename.
- `/activities`: `apps/web/src/app/activities/page.tsx`
- `/stats`: `apps/web/src/app/stats/page.tsx`
- `/map`: `apps/web/src/app/map/page.tsx`
- `/sync`: `apps/web/src/app/sync/page.tsx`
- `/data-sources`: `apps/web/src/app/data-sources/page.tsx`
- `/sync-status`: `apps/web/src/app/sync-status/page.tsx`

## Component Areas

- Map views: `apps/web/src/components/maps/`
- Route visuals: `apps/web/src/components/routes/`
- Brand/icons: `apps/web/src/components/icons/`

Legacy cyber/template/Catalyst component islands were removed in the 2026-04-30 cleanup. Keep new UI in the active app shell and page-local components unless a shared primitive is genuinely reused.

## UI Guardrails

- Keep sections dense and scannable.
- Do not remove route/map functionality during visual changes.
- Avoid decorative glow, scanlines, and neon-heavy styling.
- Keep tables readable in light and dark mode.
- Avoid introducing new nested card layouts.
- For form controls, make light mode text explicit; do not rely on inherited dark text classes.
- Dashboard route constellations may animate real route polylines, but should stay route-atlas themed: dark map grid, subdued ghost traces, sequential colored route highlights, and `prefers-reduced-motion` compatibility.
- Dashboard layout uses an annual summary, a selected activity with its GPS trace, and a paginated list. Keep the runner visible at narrow widths and preserve distance and pace on every row. Selecting a row on a phone moves focus to the preview. The stats link carries the selected year.
- One original runner (Sora) appears across the dashboard and posters. `RunnerRelay.tsx` runs, glances, blinks, brakes, waves and pushes off autonomously. Mouse and pen movement guide her gaze and an approach can elicit a small nod. Keep the athlete independent of clicks, preserve native touch scrolling and leave the separate pause control keyboard-accessible.
- `runnerMotion.ts` draws only while visible. Reduced motion, network failures and startup use a matching static image. The sheet in `public/assets/runners/motion/` contains 24 gait, 10 braking, 6 waving and 8 push-off cells, plus 75 face and 5 hair cells. The web version combines a Blender-rendered body with independently drawn face and hair layers in `scripts/runner-cels.mjs`.
- The original ImageGen design sheet lives at `docs/design/runner/sora-turnaround.png`. To inspect the model in 3D, run `blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/runner-scene.py`. It writes `output/sora-cel/Sora.blend` with the packed reference, editable stride shape keys and a native 3D head. Save any manual edits under another filename before regenerating.
- Regenerate stills, texture and the matching `src/lib/runnerAnchors.json` together using `blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/render-motion.py` with Node and the web workspace dependencies installed. Check full-body framing, foot contact and neck alignment. Verify unattended playback, gaze and lifecycle with `node scripts/test-relay.mjs`.
- Poster backgrounds use a still of the same runner selected by the period's activity mix. Keep them away from the numbers and below the visual contrast of the GPS lines.
- Stats uses a continuous week calendar with weekday labels, month markers, horizontal scrolling, keyboard selection and an intensity legend. The selected year is reflected in the URL.
- Check English, Simplified Chinese and Japanese in both themes on phones, tablets and desktop. Check both sides of the 1120px dashboard and 1380px navigation breakpoints.
