# Readium review fixes

Objective: the 12 points of the 2026-12-08 code review.
Branch: `main` (requested: "Todos los puntos en main") · Runner: `pnpm test` (node --test), `pnpm typecheck`, `pnpm lint`.

## Specs

- S1 — Undo shelf changes: a wrong tap on the shelf selector must not cost the reading dates → snackbar "Deshacer" on shelf moves (detail screen, start/finish reading).
- S2 — Re-reads keep history: leaving Leídos archives the finished reading in `pastReads`; "Tu año" counts every reading finished in the year (rating once per book). "Releer" action on read books.
- S3 — Failed writes are visible: stores report persist errors; a banner above the navigation bar warns while changes only live in memory, with "Reintentar" (re-saves the whole library and settings, replays pending deletions). Memory-only mode (database failed to open) shows a permanent warning.
- S4 — Backup v2: includes yearly goals, past readings and ISBN; v1 files keep restoring. Restore fills goals only for years without one.
- S5 — Android Auto Backup declared explicitly (`allowBackup: true`); Inicio suggests exporting a copy with 10+ books and no export (or snooze) in 60 days; the transfer screen shows the last export date.
- S6 — CI on every push/PR: test, typecheck, lint (`.github/workflows/ci.yml`).
- S7 — versionCode = 1000 + run number (survives a counter reset up to that base); a `v*` tag sets versionName.
- S8 — Optional Google Play upload from the release workflow (secret `PLAY_SERVICE_ACCOUNT_JSON`; vars `PLAY_TRACK`, default internal, and `PLAY_RELEASE_STATUS`, default draft).
- S9 — Performance: memoized filter/sort/counts in Mis libros and the Inicio summary; `useBook` reads the store map directly.
- S10 — Search memory (`remembered`) is an LRU of 500 books.
- S11 — ISBN stored on books (Google identifiers, scanned barcode, Goodreads); duplicates across sources detected by ISBN or title + first author: the detail screen opens the saved copy, Goodreads import skips them.
- S12 — `PRIVACY.md` for the Play listing.

## Log

- L1 (2026-12-08, user): review with 12 proposals → "Todos los puntos en main".
- L2: Checks: `pnpm test` 139/139, `tsc` clean, `expo lint` clean, `expo config` resolves version/versionCode/allowBackup. `expo-doctor`: 18/20, the two failures need network (Expo API, React Native Directory). Not exercised on a device.
