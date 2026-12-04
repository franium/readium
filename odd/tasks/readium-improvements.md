# Readium improvements

Objective: Goodreads import, JSON backup/restore, and the local-year fix for Inicio.
Branch: `feat/readium-mvp` (continues the MVP branch) · Delivery: `single-pr` · Runner: `pnpm test` (node --test), `pnpm typecheck`, `npx expo lint`.

## Specs

- S1 — Order accepted by the user: "La pruebo despues ve a por el resto de mejoras" → the proposed items 1, 3, 4, 5 (device test is left to the user).
- S2 — Goodreads import (proposal 3): "Goodreads deja exportar un CSV con tus estantes, puntuaciones y fechas de lectura." Map read / currently-reading / to-read to Leídos / Leyendo / Por leer, keep rating (0 = unrated), Date Read as finish date, Date Added as added date. Re-importing must not duplicate books.
- S3 — Backup (proposal 4): "Una exportación/importación en JSON te cubre de eso sin necesidad de cuentas ni servidor." Restore merges: never deletes books; a book in both keeps the most recently updated version. Assumption: invalid files are rejected whole, nothing is written.
- S4 — Year fix (proposal 5): "el 'Tu año' de Inicio calcula el año en UTC" → use the phone's local year.

## Tasks

| ID | Specs | Route | Status | Commit |
| --- | --- | --- | --- | --- |
| T1 | S4 | inline | done — RED 1 fail → GREEN 46/46 | `497f18b` |
| T2 | S2 | inline | done — RED → GREEN 57/57 | `847da01` |
| T3 | S3 | inline | done — RED → GREEN 63/63 | `1e3e170` |
| T4 | S2, S3 | inline | done — tsc, lint, 63/63, android export, expo-doctor 20/20 | `0b453f5` |

- T1: local year in `homeSummary`.
- T2: CSV parser + Goodreads mapping + store bulk import (dedupe), tests.
- T3: backup serialize/validate/merge, tests.
- T4: "Importar y exportar" screen (document picker, share sheet), entry points, cover load fallback.

Route evidence: one owner, shared store file; no disjoint parallel reason. Risk: item 1 (restore/import write over existing stored books) → one independent verifier at the feature end.

## Log

- L1 (2026-12-04, user): "Que mas deberiamos ahcer ahora?" → proposal of 5 items → "La pruebo despues ve a por el resto de mejoras"
- L2: Pending work committed first: `ecfb497` (reading dates), `2746a8a` (pnpm). `.atl/` added to `.gitignore` (local skill-registry cache).
- L3: T1 commit 497f18b also carried the package.json entries of the T4 dependencies (expo-document-picker, expo-file-system, expo-sharing); their lock and app.json landed in 0b453f5.
- L4: Typed routes needed a short `expo start` to regenerate .expo/types/router.d.ts for the new /transfer route.
- L5: Independent verifier: S1-S4 pass, no blockers (pnpm test 63/63, typecheck clean; probes in a scratch dir: Goodreads edge cases, idempotent re-import, non-destructive restore, invalid backups leave store and storage byte-identical, local year). Fixed advisories 1-3 (repeated Book Id rows skipped, Spanish adjective agreement, skipped-row wording) → 64/64. Accepted advisories: background save failures only logged (pre-existing store design), Goodreads re-import ignores rating changes without a date change, Leyendo imports have no start date.
