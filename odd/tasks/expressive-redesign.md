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
| T1 | S2 | inline | pending | |
| T2 | S9 | inline | pending | |
| T3 | S3, S8, S11 | inline | pending | |
| T4 | S1, S5, S10, S11 | inline | pending | |
| T5 | S4, S6 | inline | pending | |
| T6 | S7 | inline | pending | |

Route evidence: one sequential redesign by the parent; no parallel units with disjoint surfaces worth a writer, so inline.

## Log

- L1 (2026-12-14): "Revisa el diseño de la app que tengo conectada a adb readium. Quiero un diseño muy moderno Android 16 incluido animaciones"
- L2 (2026-12-14): critique delivered (F1–F10, 27/40); user: "Con todo".
