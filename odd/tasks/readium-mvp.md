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
| T1 | S1, S3 | inline | pending | — |
| T2 | S2, S4 | inline | pending | — |
| T3 | S4 | inline | pending | — |
| T4 | S4, S5 | inline | pending | — |
| T5 | S5 | inline | pending | — |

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
