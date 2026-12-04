# Readium MVP

Objective: a fast, local-first Expo book app with an Android 16 (M3 Expressive) blue design.
Branch: `feat/readium-mvp` · Delivery: `single-pr` (new repository, single owner) · Runner: `node --test` on pure TypeScript modules (`npm test`), plus `npx tsc --noEmit` and `npx expo lint`.

## Specs

- S1 — Stack: "Que funcione con Expo, ya sea React Native o Angular Native" → user chose "Vamos con Expo y React Native".
- S2 — Speed: "Quiero crear una app de libros que funcione muy rapida, es el motivo por el que Goodreads me pone de los nervios." Storage: "Vamos solo local."
- S3 — Design: "Me gustaria un diseño Android 16 con colores azules, animaciones Android 16 y demas." Reference: "Fijate en que estilo usa ../nutripets-mobile que usa estilo Android 16".
- S4 — Features: "Por el momento con poder guardar libros, puntuarlos y llevar un listado de Leidos y por leer estaria bien. Ademas de buscar libros claro." Plus "Pon eso de Leyendo tambien".
- S5 — Navigation: "Los tabs deberian ser Inicio, Buscar y Mis libros". Inicio content (accepted proposal): current/next read card, year stats, last read carousel, empty state leading to Buscar.

## Tasks

| ID | Specs | Route | Status | Commit |
| --- | --- | --- | --- | --- |
| T1 | S1, S3 | inline | done — tsc, lint, android bundle OK | `b46fe6b` |
| T2 | S2, S4 | inline | done — RED (missing modules) → GREEN 20/20 | `3fe18c6` |
| T3 | S4 | inline | done — RED → GREEN 37/37 (Open Library fallback added) | `603719b` |
| T4 | S4, S5 | inline | done — tsc, lint OK | `42305ed` |
| T5 | S5 | inline | done — tsc, lint, 37/37, android bundle, expo-doctor 20/20 | `7ab2ae8`, `6efe9ad` |

- T1: router, blue M3 tokens, motion springs, fonts, icons, base UI kit.
- T2: SQLite library repository + pure shelf/rating domain with tests.
- T3: Google Books search client (mapping, debounce, cache) + Buscar screen.
- T4: Mis libros (segmented Leyendo / Por leer / Leídos) + book detail with rating and shelf change.
- T5: Inicio.

Route evidence: one owner, units share theme and UI kit, no disjoint parallel reason; parent writes inline.

## Log

- L1 (2026-12-04, user): "Quiero crear una app de libros que funcione muy rapida, es el motivo por el que Goodreads me pone de los nervios. Me gustaria un diseño Android 16 con colores azules, animaciones Android 16 y demas. Por el momento con poder guardar libros, puntuarlos y llevar un listado de Leidos y por leer estaria bien. Ademas de buscar libros claro. Que funcione con Expo, ya sea React Native o Angular Native"
- L2: "Vamos solo local. Valorame Angular native aunque no use expo" → "Vamos con Expo y React Native. Fijate en que estilo usa ../nutripets-mobile que usa estilo Android 16"
- L3: "Igual un Inicio estaria bien no? Aunque no se que mosrtar ahi. Los tabs deberian ser Inicio, Buscar y Mis libros" → "Pon eso de Leyendo tambien"
- L4: Scaffolded with create-expo-app (SDK 58.1, RN 0.88.1). No Android device or emulator attached: on-device screenshots unavailable this session. `brew`, `eza`, `fd`, `bat` unavailable on this machine.
- L5: Google Books keyless returned 429 from this IP on every try; Open Library answered 200. Decision: Google Books first, Open Library fallback, optional EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY.
- L6: Verification: npm test 37/37, tsc clean, expo lint clean, expo export android OK, expo-doctor 20/20. RDD assess (base d4d48a9, committed-only): risk medium, review_due false (under_budget). Not verified: on-device rendering/motion (no device or emulator), impeccable finish review and DESIGN.md pending a device.
