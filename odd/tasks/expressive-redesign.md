# Readium expressive redesign

Objective: push the app to a modern Android 16 / M3 Expressive design with motion, closing critique findings F1–F10.
Branch: `feat/expressive-redesign` · Delivery: `single-pr` (local branch, same as previous features) · Runner: `pnpm test` (node --test), `pnpm typecheck`, `npx expo lint`, device captures via adb.

## Specs

- S1 — F1: "Container transform / transición compartida de la portada" from list rows and covers to the book screen. Assumption: JS-driven cover flight (Reanimated shared element transitions need an experimental native flag).
- S2 — F2: "Se ve markdown crudo: `*Premio Pulitzer 2007*`" → interpret or strip markdown in the synopsis.
- S3 — F3: "Barra superior grande y flexible que se colapsa con el scroll" on the tab screens.
- S4 — F4: "Carrusel M3 (multi-browse) con todos los libros que estás leyendo" on Inicio, replacing "Y 1 libro más".
- S5 — F5: "Fondo tonal sacado del color de la portada, con fade y parallax al scrollear" on the book screen.
- S6 — F6: "Indicador de progreso expresivo y un CTA corto" in "Tu 2026".
- S7 — F7: "Estado vacío con forma expresiva M3 (cookie/flower shape) animada" in Buscar.
- S8 — F8: "Buscador que se esconde al scrollear y chips de orden dentro de un menú" in Mis libros.
- S9 — F9: "Rebote con resorte y relleno animado" on rating stars.
- S10 — F10: "Variar las formas y los contenedores para marcar jerarquía" (book screen sections).
- S11 — All motion honors the system reduce-motion setting (existing convention).

## Tasks

| ID | Specs | Route | Status | Commit |
| --- | --- | --- | --- | --- |
| T1 | S2 | inline | done — RED 1 fail → GREEN 230/230; seen on device | `2bb9384` |
| T2 | S9 | inline | done — tsc/lint; not tapped on device (would write a real rating) | `6a7e884` |
| T3 | S3, S8, S11 | inline | done — device: collapse on 3 tabs, menu sorts, status bar fixed | `80e121b` |
| T4 | S1, S5, S10, S11 | inline | done — device: flight frames, backdrop light/dark, bar title | `801ad0f` |
| T5 | S4, S6 | inline | done — device: carousel snap; goal state not seen (no goal set) | `5535e5c` |
| T6 | S7 | inline | done — device: cookie badge in Buscar | `f101c77` |

Route evidence: one sequential redesign by the parent; no parallel units with disjoint surfaces worth a writer, so inline.

## Log

- L1 (2026-12-14): "Revisa el diseño de la app que tengo conectada a adb readium. Quiero un diseño muy moderno Android 16 incluido animaciones"
- L2 (2026-12-14): critique delivered (F1–F10, 27/40); user: "Con todo".
- L3 (2026-12-14): all tasks done; checks: 230/230 tests, tsc, expo lint clean. Device evidence: OnePlus, Android 13, via adb + user's Metro.
- L4 (2026-12-14): found pre-existing bug, reproduced on `main`: system Back on the book screen sends the app to the launcher instead of popping. Likely `android.predictiveBackGestureEnabled: true` (app.json) with RN back handling; fix needs a native rebuild — reported to the user, not changed.
- L5: not observed on device: star cascade (tapping writes a real rating), goal growIn (no goal set), reduce-motion paths. No reverse flight on Back (fade only).
- L6 (2026-12-14): user approved fixing Back ("Si"). Root cause: with `enableOnBackInvokedCallback="true"` this OnePlus (Android 13) dispatches Back to the framework's default Activity callback (`Activity$2 ... navigateBack` in logcat), so `ReactActivity.onBackPressed()` never runs and JS never receives `hardwareBackPress`. Fix: `android.predictiveBackGestureEnabled: false` in app.json (Android 16 + targetSdk 36 enforces predictive back anyway, where RN registers its own OnBackPressedCallback). Verified on device after prebuild + `adb install -r` (data kept): book → Back → previous tab; Importar → Mis libros → Inicio → launcher.
- L7 (2026-12-14): independent verifier on 3d0021c: fix confirmed on device (logcat now `MainActivity ... will call onBackPressed`); Back chains, sort-menu Back and root exit all pass; no code depends on predictive back. Correction to L6: "Android 16 enforces predictive back regardless of the flag" is unverified; Back reaches JS on API 36 either way (`ReactActivity.java:31-36,62-63,115-117`). Only loss: system predictive-back animation on Android 13-15.
- L8 (2026-12-14): Reanimated warning "Dependencies should only be used on the web" came from `useDerivedValue(..., [deps])` in NavigationBar; replaced with shared value + effect. Cold start logcat: 0 occurrences (was 2). 230/230, tsc, lint.
- L9 (2026-12-14): user asked to test stars and goal bar. Stars on La carretera: burst frames show press shrink, star 1 filled with overshoot while 2-4 still empty, then 4 filled (cascade confirmed); rating cleared again (back to none). Goal: set 12 → "0 de 12 libros" figure + bar render; growth from 0 not visible with 0 books read; a temporary 0.6 override (reverted, never committed) rendered the bar at 60% but screencap (~400 ms) missed the spring. Goal removed again ("Quitar meta"). Hardcover sync only pulls progress, never pushes ratings.
