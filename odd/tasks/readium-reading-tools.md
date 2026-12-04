# Readium reading tools

Objective: reading progress, yearly goal, ISBN scanning, sort/filter in Mis libros, and private notes.
Branch: `feat/readium-mvp` · Delivery: `single-pr` (local branch, same as previous features) · Runner: `pnpm test` (node --test), `pnpm typecheck`, `npx expo lint`.

## Specs

- S1 — Progress (proposal 1): "Anotar la página actual en los libros de Leyendo y ver una barra de progreso en Inicio." Page is a whole number ≥ 0 and not above the page count when it is known.
- S2 — Yearly goal (proposal 2): "Una meta tipo "24 libros en 2026" dentro de la tarjeta "Tu 2026" que ya está en Inicio." Assumption: one goal per year, stored on the phone; no goal shows the current card unchanged plus a way to set one.
- S3 — ISBN scan (proposal 3): "Apuntás al código de barras y se añade el libro en un segundo. `expo-camera` viene incluido en Expo Go". Assumption: the scan opens the book's detail so the user picks the shelf (same as a search result).
- S4 — Sort/filter (proposal 4): "Ordenar y filtrar en Mis libros por fecha, puntuación o autor, con búsqueda local."
- S5 — Notes (proposal 5): "Notas o reseña privada por libro."
- S6 — Compatibility (assumption, follows from S1/S5): books saved before this change and backups exported before it keep loading and restoring; new fields travel in backups.

## Tasks

| ID | Specs | Route | Status | Commit |
| --- | --- | --- | --- | --- |
| T1 | S1, S5, S6 | inline | pending | |
| T2 | S4 | inline | pending | |
| T3 | S2 | inline | pending | |
| T4 | S3 | inline | pending | |
| T5 | S1-S6 | delegated verifier | pending | |

- T1: `currentPage` and `notes` on Book (domain, store, load defaults, backup), progress UI in detail and Inicio, notes section in detail.
- T2: pure sort/filter function + search field and sort chips in Mis libros.
- T3: settings table (schema v2 migration), goal store, goal in "Tu 2026".
- T4: expo-camera dependency, /scan screen, entry in Buscar.
- T5: independent verifier at feature end (risk: persisted format + migration + dependency).

Route evidence: one owner, shared files (book.ts, store, detail screen); no parallel writer reason. Forecast ≈ 900 authored lines; single-pr kept as in the previous features (local branch, nothing pushed).

## Log

- L1 (2026-12-04, user): "Que mas crees que deberiamos de añadir" → 5 proposals → "Vamos con todos"
