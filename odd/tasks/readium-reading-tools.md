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
| T1 | S1, S5, S6 | inline | done — RED 8 fail → GREEN 82/82 | `4e75c48` |
| T2 | S4 | inline | done — RED 1 fail → GREEN 87/87 | `08558a9` |
| T3 | S2 | inline | done — RED 2 fail → GREEN 96/96 | `b76c1d5` |
| T4 | S3 | inline | done — RED 1 fail → GREEN 98/98, tsc, lint, expo-doctor 20/20 | `154f8af` |
| T5 | S1-S6 | delegated verifier | done — S2-S6 pass, S1 blocker fixed (regression test) → 101/101 | `bd61eb5`, `aa4fdb9` |

- T1: `currentPage` and `notes` on Book (domain, store, load defaults, backup), progress UI in detail and Inicio, notes section in detail.
- T2: pure sort/filter function + search field and sort chips in Mis libros.
- T3: settings table (schema v2 migration), goal store, goal in "Tu 2026".
- T4: expo-camera dependency, /scan screen, entry in Buscar.
- T5: independent verifier at feature end (risk: persisted format + migration + dependency).

Route evidence: one owner, shared files (book.ts, store, detail screen); no parallel writer reason. Forecast ≈ 900 authored lines; single-pr kept as in the previous features (local branch, nothing pushed).

## Log

- L1 (2026-12-04, user): "Que mas crees que deberiamos de añadir" → 5 proposals → "Vamos con todos"
- L2: T1-T4 checks: tests, typecheck and lint clean after each task. On-device check pending: the phone locked (PIN) during T1, so the visual pass is batched after T5.
- L3: package.json carries an unrelated working-tree change from the user's `expo run:android` (scripts android/ios). T4 staged only the expo-camera line; the scripts change stays unstaged.
- L4: Decisions: progress resets when a new reading starts; notes trimmed, empty = none, max 5000; Mis libros search filters within the shelf and shelf counts show matches; date sort uses finish/start/added date per shelf; goal pace = floor(goal × elapsed share of the year); goals live in a new `settings` table (schema v2, additive step migration), not in backups; ISBN scan accepts EAN-13 978/979 with a valid check digit, Google then Open Library (`isbn:` verified on Open Library).
- L5: Independent verifier: S2-S6 pass; S1 blocker — a Google volume with pageCount 0 made setCurrentPage throw from the page dialog. Fixed by treating 0 as unknown (test "page count 0"), recheck = that test GREEN. Advisory 3 fixed too: ISBN queries fall back to Open Library when Google returns no result (tests "ISBN lookups"). Accepted advisories: default Mis libros order is now the per-shelf date (requested "ordenar por fecha"; previously updatedAt); backups accept page/notes values the UI would reject (out-of-domain); goal pace rounds down (lenient).
- L6: On-device pass (light theme): progress dialog + bar on Inicio and detail, goal set/pace text, Mis libros search and sort chips, notes saved on leave, scan permission screen. Camera scanning itself not exercised (permission left to the user). Polish `aa4fdb9`: no active segment at 0 %, icon on "Anotar página", progress bar on Leyendo rows.
